// Package billing owns Relay's subscription plans + iPaymu integration.
//
// The design keeps plan definitions in Go (not a DB table) because they
// change ~never and belong in code review. If a plan changes, we deploy — no
// runtime toggles, no admin UI, no surprises. When someone actually asks for
// a custom plan, that's a business conversation, not a config change.
//
// The three-tier ladder:
//
//   starter  — free, 1 number / 1 agent / 100 conv, no premium features
//   pro      — Rp 150k/mo, 3 / 5 / 2000, voice + tools + integrations
//   business — Rp 490k/mo, unlimited on everything
//
// `Unlimited` is encoded as -1 in the int fields so callers can do a simple
// `if limit >= 0 && count >= limit { block }` check.

package billing

import (
	"context"
	"database/sql"
	"log"
	"time"

	"github.com/bimamaulanaaa/WHY/backend/internal/database"
)

const Unlimited = -1

// PlanID is the machine-readable slug we persist to DB and hand to iPaymu.
type PlanID string

const (
	PlanStarter  PlanID = "starter"
	PlanPro      PlanID = "pro"
	PlanBusiness PlanID = "business"
)

// Plan is a subscription tier + everything it entitles you to. Kept flat so
// the handler can serialise it directly into JSON for the /billing/plans
// endpoint without further shaping.
type Plan struct {
	ID       PlanID `json:"id"`
	Name     string `json:"name"`
	Tagline  string `json:"tagline"`
	PriceIDR int    `json:"price_idr"`

	// Limits. -1 means unlimited.
	MaxWANumbers            int `json:"max_wa_numbers"`
	MaxAgents               int `json:"max_agents"`
	MaxConversationsMonthly int `json:"max_conversations_monthly"`
	MaxTeamSeats            int `json:"max_team_seats"`

	// Feature flags — presence of the feature at all, independent of limits.
	Voice               bool `json:"voice"`
	HTTPTools           bool `json:"http_tools"`
	GoogleIntegrations  bool `json:"google_integrations"`
	Orchestration       bool `json:"orchestration"`
	AnalyticsDays       int  `json:"analytics_days"` // rolling window; -1 = full
	BackupRetentionDays int  `json:"backup_retention_days"`

	// UI copy pointing at the most-popular tier. Purely cosmetic.
	Featured bool `json:"featured,omitempty"`
}

// Catalog is the ordered list of plans, cheapest first. Callers should NOT
// mutate this — it's shared across requests.
var Catalog = []Plan{
	{
		ID: PlanStarter, Name: "Starter", Tagline: "Try Relay with your personal WhatsApp.",
		PriceIDR:                0,
		MaxWANumbers:            1,
		MaxAgents:               1,
		MaxConversationsMonthly: 100,
		MaxTeamSeats:            1,
		Voice:                   false,
		HTTPTools:               false,
		GoogleIntegrations:      false,
		Orchestration:           false,
		AnalyticsDays:           1,
		BackupRetentionDays:     7,
	},
	{
		ID: PlanPro, Name: "Pro", Tagline: "For small businesses running 1-3 WhatsApp numbers.",
		PriceIDR:                150_000,
		MaxWANumbers:            3,
		MaxAgents:               5,
		MaxConversationsMonthly: 2000,
		MaxTeamSeats:            5,
		Voice:                   true,
		HTTPTools:               true,
		GoogleIntegrations:      true,
		Orchestration:           true,
		AnalyticsDays:           30,
		BackupRetentionDays:     30,
		Featured:                true,
	},
	{
		ID: PlanBusiness, Name: "Business", Tagline: "For teams and multiple locations.",
		PriceIDR:                490_000,
		MaxWANumbers:            Unlimited,
		MaxAgents:               Unlimited,
		MaxConversationsMonthly: Unlimited,
		MaxTeamSeats:            Unlimited,
		Voice:                   true,
		HTTPTools:               true,
		GoogleIntegrations:      true,
		Orchestration:           true,
		AnalyticsDays:           -1,
		BackupRetentionDays:     90,
	},
}

// PlanByID looks up a plan by its slug. Returns zero-value plan + false if
// not found — callers should treat that as "invalid input", not "starter".
func PlanByID(id PlanID) (Plan, bool) {
	for _, p := range Catalog {
		if p.ID == id {
			return p, true
		}
	}
	return Plan{}, false
}

// Starter returns the default plan every tenant is on when they haven't paid.
func Starter() Plan {
	p, _ := PlanByID(PlanStarter)
	return p
}

// Subscription is what we persist per tenant in public.subscriptions.
type Subscription struct {
	TenantID            string    `db:"tenant_id"                json:"tenant_id"`
	Plan                PlanID    `db:"plan"                     json:"plan"`
	Status              string    `db:"status"                   json:"status"` // active / past_due / cancelled
	CurrentPeriodEnd    time.Time `db:"current_period_end"       json:"current_period_end"`
	IPaymuTransactionID *string   `db:"ipaymu_transaction_id"    json:"-"`
	UpdatedAt           time.Time `db:"updated_at"               json:"-"`
}

// CurrentPlan resolves a tenant's active plan by reading public.subscriptions
// and falling back to Starter when there's no row, or when the subscription
// has lapsed (current_period_end in the past). All enforcement code should
// call this — never look up the raw row.
func CurrentPlan(ctx context.Context, tenantID string) Plan {
	sub, err := currentSubscription(ctx, tenantID)
	if err != nil {
		if err != sql.ErrNoRows {
			log.Printf("billing: CurrentPlan lookup failed for %s: %v", tenantID, err)
		}
		return Starter()
	}
	// A cancelled-but-still-in-period subscription still entitles the tenant
	// until the period ends. That matches customer expectations ("I paid for
	// this month even after cancelling").
	if sub.Status == "cancelled" && time.Now().After(sub.CurrentPeriodEnd) {
		return Starter()
	}
	if sub.Status != "active" && sub.Status != "cancelled" {
		return Starter()
	}
	if time.Now().After(sub.CurrentPeriodEnd) {
		return Starter()
	}
	p, ok := PlanByID(sub.Plan)
	if !ok {
		return Starter()
	}
	return p
}

// CurrentSubscription returns the raw row for surfacing on the Billing page
// (status + renewal date). Handlers can call this alongside CurrentPlan.
func CurrentSubscription(ctx context.Context, tenantID string) (*Subscription, error) {
	sub, err := currentSubscription(ctx, tenantID)
	if err == sql.ErrNoRows {
		return nil, nil
	}
	return sub, err
}

func currentSubscription(ctx context.Context, tenantID string) (*Subscription, error) {
	var s Subscription
	err := database.DB.GetContext(ctx, &s,
		"SELECT tenant_id::text, plan, status, current_period_end, ipaymu_transaction_id, updated_at FROM public.subscriptions WHERE tenant_id=$1",
		tenantID)
	if err != nil {
		return nil, err
	}
	return &s, nil
}

package billing

// Subscription persistence — thin wrappers around the public.subscriptions
// table. Kept separate from plans.go so the plan catalog stays pure and can
// be unit-tested without a DB.

import (
	"context"
	"time"

	"github.com/bimamaulanaaa/WHY/backend/internal/database"
)

// ActivatePlan writes/updates a paid subscription for a tenant. Called by the
// iPaymu webhook after signature verification succeeds. The billing period
// runs 30 days from now — iPaymu tells us "paid on this date", we compute
// the period end ourselves rather than trusting client-supplied dates.
//
// Idempotent: if the same transactionID has already been recorded, we still
// upsert (safe against webhook retries).
func ActivatePlan(ctx context.Context, tenantID string, plan PlanID, transactionID string) error {
	// A calendar month is fuzzy; 30 days is what iPaymu bills against.
	end := time.Now().UTC().Add(30 * 24 * time.Hour)
	_, err := database.DB.ExecContext(ctx, `
		INSERT INTO public.subscriptions (tenant_id, plan, status, current_period_end, ipaymu_transaction_id, updated_at)
		VALUES ($1, $2, 'active', $3, $4, CURRENT_TIMESTAMP)
		ON CONFLICT (tenant_id) DO UPDATE
			SET plan = EXCLUDED.plan,
			    status = 'active',
			    current_period_end = EXCLUDED.current_period_end,
			    ipaymu_transaction_id = EXCLUDED.ipaymu_transaction_id,
			    updated_at = CURRENT_TIMESTAMP
	`, tenantID, string(plan), end, transactionID)
	return err
}

// MarkFailed transitions the subscription to a non-paying state without
// deleting it — the previous plan info is useful for support triage. Called
// on payment failure webhooks.
//
// It never touches a subscription that is still paid for. Plans are bought as
// one-off periods with no auto-renewal, so a failed or expired invoice is
// always a new purchase attempt — a Pro customer abandoning an upgrade to
// Business, say. Marking their row past_due would drop them to Starter for a
// period they already paid. Lapsing at the end of a paid period is handled by
// CurrentPlan comparing current_period_end, not by this.
func MarkFailed(ctx context.Context, tenantID string) error {
	_, err := database.DB.ExecContext(ctx,
		`UPDATE public.subscriptions SET status='past_due', updated_at=CURRENT_TIMESTAMP
		 WHERE tenant_id=$1
		   AND NOT (status IN ('active', 'cancelled') AND current_period_end > CURRENT_TIMESTAMP)`,
		tenantID,
	)
	return err
}

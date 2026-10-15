package billing

// HTTP handlers for the billing endpoints:
//
//   GET  /billing/plans          — public plan catalog (no auth)
//   GET  /billing/subscription   — current tenant's plan + status (auth)
//   POST /billing/checkout       — create iPaymu session, return redirect URL
//   POST /webhooks/ipaymu/notify — iPaymu payment result callback
//
// Wired in cmd/api/main.go.

import (
	"encoding/json"
	"fmt"
	"io"
	"log"
	"net/http"
	"os"
	"strings"
	"time"

	"github.com/gin-gonic/gin"

	"github.com/bimamaulanaaa/WHY/backend/internal/database"
	"github.com/bimamaulanaaa/WHY/backend/internal/metrics"
)

type Handler struct {
	Client *Client // nil if IPAYMU_* env is unset — checkout returns 503
}

func NewHandler() *Handler {
	// Start every plan's checkout counters at zero, so the billing-errors
	// alert's increase() sees the first gateway error after a restart.
	for _, p := range Catalog {
		metrics.BillingCheckoutInit(string(p.ID))
	}
	return &Handler{Client: NewClient()}
}

// unknownPlanLabel stands in for the plan label when the request named no
// plan Relay sells, or was not read at all.
const unknownPlanLabel = "unknown"

// planLabel is the metric label for a requested plan: its id when it is one
// of ours, else unknownPlanLabel. The raw value comes from the request body
// and must never become a label itself.
func planLabel(requested string) string {
	if p, ok := PlanByID(PlanID(requested)); ok {
		return string(p.ID)
	}
	return unknownPlanLabel
}

// ListPlans returns the static catalog. Public so unauthenticated visitors
// can see pricing (e.g., a public /pricing page later).
func (h *Handler) ListPlans(c *gin.Context) {
	c.JSON(http.StatusOK, gin.H{"plans": Catalog})
}

// CurrentSubscription returns the caller tenant's current plan + status +
// renewal date. Falls back to Starter when there's no row (never returns
// 404 — every tenant has an effective plan).
func (h *Handler) CurrentSubscription(c *gin.Context) {
	tenantID := c.GetString("tenant_id")
	sub, err := CurrentSubscription(c.Request.Context(), tenantID)
	if err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{"error": "db error"})
		return
	}
	plan := CurrentPlan(c.Request.Context(), tenantID)
	resp := gin.H{"plan": plan}
	if sub != nil {
		resp["status"] = sub.Status
		resp["current_period_end"] = sub.CurrentPeriodEnd
	} else {
		resp["status"] = "active" // starter is always "active"
	}
	c.JSON(http.StatusOK, resp)
}

type checkoutReq struct {
	Plan string `json:"plan" binding:"required"`
}

// Checkout creates an iPaymu payment session for the requested plan and
// returns the hosted-checkout URL. Downgrading (Pro→Starter) is not a
// checkout; users cancel their subscription via a separate flow later.
func (h *Handler) Checkout(c *gin.Context) {
	if h.Client == nil {
		// The body is not read here, so the plan is not known.
		metrics.BillingCheckout(unknownPlanLabel, metrics.CheckoutUnconfigured)
		c.JSON(http.StatusServiceUnavailable, gin.H{"error": "billing_unconfigured"})
		return
	}
	tenantID := c.GetString("tenant_id")
	userID := c.GetString("user_id")

	var req checkoutReq
	if err := c.ShouldBindJSON(&req); err != nil {
		metrics.BillingCheckout(unknownPlanLabel, metrics.CheckoutBadRequest)
		c.JSON(http.StatusBadRequest, gin.H{"error": "invalid body"})
		return
	}
	plan, ok := PlanByID(PlanID(req.Plan))
	if !ok || plan.PriceIDR == 0 {
		metrics.BillingCheckout(planLabel(req.Plan), metrics.CheckoutBadRequest)
		c.JSON(http.StatusBadRequest, gin.H{"error": "plan_not_purchasable"})
		return
	}

	// Look up the operator so iPaymu can prefill buyer info + email the
	// receipt. Non-fatal if any of these are missing.
	var u struct {
		Name  string `db:"name"`
		Email string `db:"email"`
	}
	_ = database.DB.Get(&u, "SELECT name, email FROM public.users WHERE id=$1", userID)

	frontBase := strings.TrimRight(os.Getenv("FRONTEND_BASE_URL"), "/")
	if frontBase == "" {
		frontBase = "http://localhost:8081"
	}

	// referenceID lets the webhook match the payment back to a tenant + plan.
	// Format is namespaced so we can spot ours in the iPaymu dashboard.
	refID := fmt.Sprintf("relay-%s-%s-%d", tenantID, plan.ID, time.Now().Unix())

	resp, err := h.Client.CreatePayment(c.Request.Context(), CreatePaymentReq{
		Product:     []string{fmt.Sprintf("Relay %s Monthly", plan.Name)},
		Qty:         []int{1},
		Price:       []int{plan.PriceIDR},
		ReturnURL:   frontBase + "/billing/success",
		CancelURL:   frontBase + "/billing/failed",
		NotifyURL:   frontBase + "/_api/webhooks/ipaymu/notify",
		ReferenceID: refID,
		BuyerName:   u.Name,
		BuyerEmail:  u.Email,
	})
	if err != nil {
		log.Printf("billing: iPaymu create-payment failed for tenant=%s plan=%s: %v", tenantID, plan.ID, err)
		metrics.BillingCheckout(string(plan.ID), metrics.CheckoutGatewayError)
		c.JSON(http.StatusBadGateway, gin.H{"error": "payment_gateway_unavailable"})
		return
	}
	metrics.BillingCheckout(string(plan.ID), metrics.CheckoutCreated)
	c.JSON(http.StatusOK, gin.H{
		"redirect_url": resp.Data.URL,
		"session_id":   resp.Data.SessionID,
		"reference_id": refID,
	})
}

// Notify handles the iPaymu webhook that fires when payment resolves. The
// body may arrive as JSON or form-encoded depending on iPaymu's mood — we
// accept either.
//
// We match the reference_id we sent back to a tenant + plan, and either
// activate the subscription on success or mark it past_due on failure.
// Signature verification is best-effort in sandbox (iPaymu's sandbox often
// omits the signature header); in prod we would refuse without it.
func (h *Handler) Notify(c *gin.Context) {
	raw, _ := io.ReadAll(c.Request.Body)
	c.Request.Body.Close()

	// iPaymu is inconsistent — JSON when configured that way, form otherwise.
	params := map[string]string{}
	ct := c.Request.Header.Get("Content-Type")
	if strings.HasPrefix(ct, "application/json") {
		_ = json.Unmarshal(raw, &params)
	} else {
		// Restore body and let gin parse form.
		c.Request.Body = io.NopCloser(strings.NewReader(string(raw)))
		if err := c.Request.ParseForm(); err == nil {
			for k, v := range c.Request.PostForm {
				if len(v) > 0 {
					params[k] = v[0]
				}
			}
		}
	}

	refID := firstNonEmpty(params["reference_id"], params["referenceId"])
	statusCode := firstNonEmpty(params["status_code"], params["statusCode"], params["status"])
	transactionID := firstNonEmpty(params["trx_id"], params["trxId"], params["transactionId"])

	log.Printf("billing: iPaymu notify raw=%q parsed ref=%q status=%q trx=%q", string(raw), refID, statusCode, transactionID)

	tenantID, planID, ok := parseReferenceID(refID)
	if !ok {
		// Not ours (or malformed) — respond 200 so iPaymu stops retrying but
		// don't touch our DB.
		metrics.BillingNotify(metrics.NotifyIgnored)
		c.JSON(http.StatusOK, gin.H{"ok": true, "note": "unknown_reference"})
		return
	}

	// SECURITY: never trust the notify body's status. This URL is public and
	// unauthenticated, so anyone could POST a forged "status=success". Instead
	// we take only the trx_id from the webhook and ask iPaymu's own API what the
	// real status is — a forged POST can't make iPaymu confirm a payment that
	// never happened.
	if transactionID == "" {
		log.Printf("billing: notify without trx_id (ref=%s) — ignoring", refID)
		metrics.BillingNotify(metrics.NotifyIgnored)
		c.JSON(http.StatusOK, gin.H{"ok": true, "note": "no_trx"})
		return
	}
	if h.Client == nil {
		// A payment for one of our references that Relay cannot check: as
		// much a verify error as iPaymu being unreachable, and as urgent.
		metrics.BillingNotify(metrics.NotifyVerifyError)
		c.JSON(http.StatusServiceUnavailable, gin.H{"error": "billing_unconfigured"})
		return
	}
	verified, err := h.Client.CheckTransaction(c.Request.Context(), transactionID)
	if err != nil {
		// Can't confirm right now — do NOT activate. 500 so iPaymu retries later.
		log.Printf("billing: CheckTransaction failed trx=%s: %v", transactionID, err)
		metrics.BillingNotify(metrics.NotifyVerifyError)
		c.JSON(http.StatusInternalServerError, gin.H{"error": "verify_failed"})
		return
	}
	vStatus, vDesc := verified.Data.Status, verified.Data.StatusDesc
	log.Printf("billing: verified trx=%s status=%d desc=%q (body claimed %q) tenant=%s plan=%s",
		transactionID, vStatus, vDesc, statusCode, tenantID, planID)

	switch {
	case vStatus == 1 || statusIsSuccess(vDesc):
		if err := ActivatePlan(c.Request.Context(), tenantID, PlanID(planID), transactionID); err != nil {
			log.Printf("billing: ActivatePlan failed: %v", err)
			// Paid but not activated: the customer is owed a plan, so this
			// counts with the errors that page someone.
			metrics.BillingNotify(metrics.NotifyVerifyError)
			c.JSON(http.StatusInternalServerError, gin.H{"error": "activation_failed"})
			return
		}
		metrics.BillingNotify(metrics.NotifyActivated)
		log.Printf("billing: activated tenant=%s plan=%s trx=%s", tenantID, planID, transactionID)
	case vStatus < 0 || statusIsFailed(vDesc):
		_ = MarkFailed(c.Request.Context(), tenantID)
		metrics.BillingNotify(metrics.NotifyFailed)
		log.Printf("billing: marked past_due tenant=%s trx=%s desc=%q", tenantID, transactionID, vDesc)
	case vStatus == 0 || statusIsPending(vDesc):
		metrics.BillingNotify(metrics.NotifyPending)
		log.Printf("billing: pending payment tenant=%s trx=%s — waiting for settlement", tenantID, transactionID)
	default:
		metrics.BillingNotify(metrics.NotifyUnknown)
		log.Printf("billing: unknown verified status %d/%q for tenant=%s — ignoring", vStatus, vDesc, tenantID)
	}
	c.JSON(http.StatusOK, gin.H{"ok": true})
}

// parseReferenceID splits "relay-<tenantUUID>-<plan>-<unix>" back into its
// pieces. Anything else returns ok=false so we ignore the webhook safely.
func parseReferenceID(ref string) (tenant, plan string, ok bool) {
	if !strings.HasPrefix(ref, "relay-") {
		return "", "", false
	}
	parts := strings.Split(ref, "-")
	// Tenant UUIDs contain 4 dashes, so total parts = 1(relay) + 5(uuid) + 1(plan) + 1(unix) = 8
	if len(parts) < 8 {
		return "", "", false
	}
	tenant = strings.Join(parts[1:6], "-")
	plan = parts[6]
	return tenant, plan, true
}

func statusIsSuccess(s string) bool {
	switch strings.ToLower(strings.TrimSpace(s)) {
	case "1", "berhasil", "success", "successful", "paid", "completed":
		return true
	}
	return false
}

// statusIsPending covers iPaymu's "invoice created, waiting for payment"
// signal. Sent once as soon as the user hits the checkout page — before
// they've done anything. NOT a failure; just an FYI.
func statusIsPending(s string) bool {
	switch strings.ToLower(strings.TrimSpace(s)) {
	case "0", "pending", "menunggu", "waiting", "awaiting":
		return true
	}
	return false
}

// statusIsFailed is only true for explicit terminal-failure signals.
// Anything else (including unknown values) is ignored so we don't corrupt
// subscription state on a webhook we don't understand.
func statusIsFailed(s string) bool {
	switch strings.ToLower(strings.TrimSpace(s)) {
	case "-1", "-2", "failed", "gagal", "cancelled", "canceled", "expired", "kedaluwarsa":
		return true
	}
	return false
}

func firstNonEmpty(v ...string) string {
	for _, s := range v {
		if s != "" {
			return s
		}
	}
	return ""
}

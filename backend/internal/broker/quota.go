package broker

// Monthly conversation quota.
//
// Every plan advertises a MaxConversationsMonthly figure and the pricing page
// shows it, but nothing used to check it: a Starter tenant could drive an
// unbounded number of LLM calls. This enforces the number the customer was
// actually sold.
//
// The quota gates the AI reply only. Inbound messages are still stored and
// still appear in the inbox, so nothing is lost — the workspace just stops
// answering automatically until the next month or an upgrade. Silently
// dropping customer messages would be far worse than pausing automation.

import (
	"context"
	"log"

	"github.com/bimamaulanaaa/WHY/backend/internal/billing"
	"github.com/bimamaulanaaa/WHY/backend/internal/database"
)

// aiQuotaExceeded reports whether this tenant has already used up the
// conversations its plan allows for the current calendar month.
//
// Counts conversations that saw activity this month, which is what
// "conversations / month" means on the pricing page.
func aiQuotaExceeded(tenantID string) bool {
	plan := billing.CurrentPlan(context.Background(), tenantID)
	if plan.MaxConversationsMonthly < 0 {
		return false // Unlimited (Business)
	}

	schema := database.FormatTenantSchema(tenantID)
	if schema == "" {
		return false
	}

	var used int
	err := database.DB.Get(&used,
		"SELECT count(*) FROM "+schema+".conversations WHERE last_message_at >= date_trunc('month', now())")
	if err != nil {
		// Fail open: a counting error must not silence every tenant's agent.
		// The cost of over-serving briefly is far lower than the cost of the
		// product appearing dead to paying customers.
		log.Printf("[Quota] count failed for tenant %s (allowing reply): %v", tenantID, err)
		return false
	}

	if used > plan.MaxConversationsMonthly {
		log.Printf("[Quota] tenant %s over plan %s: %d/%d conversations this month — pausing AI replies",
			tenantID, plan.ID, used, plan.MaxConversationsMonthly)
		return true
	}
	return false
}

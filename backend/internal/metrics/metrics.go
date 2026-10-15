// Package metrics holds every Prometheus metric the API exports, and the
// helpers call sites use to record them.
//
// The metrics live on the default registry, next to the Go runtime and
// process collectors, and are served by a listener of their own (server.go),
// never by the public router. Grafana Alloy scrapes them every 60s and keeps
// only the series the dashboards and alerts read.
//
// Every label value is a fixed, low-cardinality enum: the typed constants
// below, a Gin route template, a plan id or a provider:model from LLM_CHAIN.
// No tenant id, phone number, email, message text or URL ever becomes a
// label, both for privacy and because Grafana Cloud's free tier caps the
// number of series.
package metrics

import (
	"time"

	"github.com/prometheus/client_golang/prometheus"
	"github.com/prometheus/client_golang/prometheus/promauto"
)

// Sender is who wrote a message, the sender label of relay_messages_total.
type Sender string

const (
	SenderCustomer Sender = "customer"
	SenderAI       Sender = "ai"
	SenderHuman    Sender = "human"
	// SenderSystem is Relay itself: escalation alerts to the operator.
	SenderSystem Sender = "system"
)

// WebhookResult is what happened to one GoWA webhook event.
type WebhookResult string

const (
	WebhookProcessed WebhookResult = "processed"
	WebhookDuplicate WebhookResult = "duplicate"
	WebhookIgnored   WebhookResult = "ignored"
	WebhookRejected  WebhookResult = "rejected"
	WebhookError     WebhookResult = "error"
)

// ReplyResult is how one AI reply run ended.
type ReplyResult string

const (
	ReplySent      ReplyResult = "sent"
	ReplyEscalated ReplyResult = "escalated"
	ReplyFailed    ReplyResult = "failed"
	// ReplyDropped is a run that stopped on purpose without replying: the
	// customer wrote again mid-run (the next run answers both), or the agent
	// is switched off.
	ReplyDropped       ReplyResult = "dropped"
	ReplyQuotaExceeded ReplyResult = "quota_exceeded"
)

// EscalationReason is why the AI handed a conversation to a human.
type EscalationReason string

const (
	EscalationTool     EscalationReason = "tool"
	EscalationLLMError EscalationReason = "llm_error"
	EscalationOther    EscalationReason = "other"
)

// LLMOutcome is how one entry of the provider chain fared on one request.
type LLMOutcome string

const (
	LLMOK              LLMOutcome = "ok"
	LLMError           LLMOutcome = "error"
	LLMTimeout         LLMOutcome = "timeout"
	LLMRateLimited     LLMOutcome = "rate_limited"
	LLMSkippedCooldown LLMOutcome = "skipped_cooldown"
)

// CheckoutResult is how one POST /billing/checkout ended.
type CheckoutResult string

const (
	CheckoutCreated      CheckoutResult = "created"
	CheckoutGatewayError CheckoutResult = "gateway_error"
	CheckoutUnconfigured CheckoutResult = "unconfigured"
	CheckoutBadRequest   CheckoutResult = "bad_request"
)

// NotifyResult is how one iPaymu payment notification ended.
type NotifyResult string

const (
	NotifyActivated NotifyResult = "activated"
	NotifyFailed    NotifyResult = "failed"
	NotifyPending   NotifyResult = "pending"
	NotifyUnknown   NotifyResult = "unknown"
	// NotifyVerifyError is a payment Relay could not settle: iPaymu could not
	// confirm it, or confirmed it and activating the plan failed.
	NotifyVerifyError NotifyResult = "verify_error"
	NotifyIgnored     NotifyResult = "ignored"
)

var (
	httpRequests = promauto.NewCounterVec(prometheus.CounterOpts{
		Name: "relay_http_requests_total",
		Help: "HTTP requests served by the public API, by method, route template and status class.",
	}, []string{"method", "route", "status_class"})

	httpDuration = promauto.NewHistogramVec(prometheus.HistogramOpts{
		Name:    "relay_http_request_duration_seconds",
		Help:    "Time to serve an HTTP request, by method and route template. Not observed for /ws, whose duration is the socket's lifetime.",
		Buckets: []float64{.05, .1, .25, .5, 1, 2.5, 5, 10, 30},
	}, []string{"method", "route"})

	httpInFlight = promauto.NewGauge(prometheus.GaugeOpts{
		Name: "relay_http_requests_in_flight",
		Help: "HTTP requests being served right now, open /ws sockets excluded.",
	})

	messages = promauto.NewCounterVec(prometheus.CounterOpts{
		Name: "relay_messages_total",
		Help: "WhatsApp messages stored or sent, by direction and who wrote them.",
	}, []string{"direction", "sender"})

	webhookEvents = promauto.NewCounterVec(prometheus.CounterOpts{
		Name: "relay_wa_webhook_events_total",
		Help: "GoWA webhook events, by what Relay did with them.",
	}, []string{"result"})

	aiReplies = promauto.NewCounterVec(prometheus.CounterOpts{
		Name: "relay_ai_replies_total",
		Help: "AI reply runs, by how they ended.",
	}, []string{"result"})

	aiReplyDuration = promauto.NewHistogram(prometheus.HistogramOpts{
		Name:    "relay_ai_reply_duration_seconds",
		Help:    "Time from an AI run starting (after the debounce window) to its reply being sent.",
		Buckets: []float64{1, 2.5, 5, 10, 20, 30, 60, 120},
	})

	aiEscalations = promauto.NewCounterVec(prometheus.CounterOpts{
		Name: "relay_ai_escalations_total",
		Help: "Conversations the AI handed to a human, by reason.",
	}, []string{"reason"})

	llmRequests = promauto.NewCounterVec(prometheus.CounterOpts{
		Name: "relay_llm_requests_total",
		Help: "LLM chain attempts, one per entry per request, by provider, model and outcome.",
	}, []string{"provider", "model", "outcome"})

	llmDuration = promauto.NewHistogramVec(prometheus.HistogramOpts{
		Name:    "relay_llm_request_duration_seconds",
		Help:    "Time an LLM attempt that was actually sent took, by provider.",
		Buckets: []float64{.5, 1, 2.5, 5, 10, 15, 25, 60},
	}, []string{"provider"})

	llmChainFailures = promauto.NewCounter(prometheus.CounterOpts{
		Name: "relay_llm_chain_failures_total",
		Help: "LLM requests that got no usable reply from any chain entry.",
	})

	llmTokens = promauto.NewCounterVec(prometheus.CounterOpts{
		Name: "relay_llm_tokens_total",
		Help: "Tokens the providers reported using, by provider and kind (prompt or completion).",
	}, []string{"provider", "kind"})

	billingCheckout = promauto.NewCounterVec(prometheus.CounterOpts{
		Name: "relay_billing_checkout_total",
		Help: "Checkout attempts, by plan id and result.",
	}, []string{"plan", "result"})

	billingNotify = promauto.NewCounterVec(prometheus.CounterOpts{
		Name: "relay_billing_notify_total",
		Help: "iPaymu payment notifications, by result.",
	}, []string{"result"})

	waDevices = promauto.NewGaugeVec(prometheus.GaugeOpts{
		Name: "relay_wa_devices",
		Help: "Paired WhatsApp numbers, by whether GoWA reports them connected right now.",
	}, []string{"state"})

	tenants = promauto.NewGauge(prometheus.GaugeOpts{
		Name: "relay_tenants",
		Help: "Workspaces (tenants) in the database.",
	})
)

// The alerts use increase(), which needs a sample from before the first
// event: a series that first appears at 1 shows no increase at all. So every
// fixed label combination starts at zero here, and the data-driven ones (LLM
// entries, plans) start at zero through LLMInit and BillingCheckoutInit.
func init() {
	messages.WithLabelValues("inbound", string(SenderCustomer))
	for _, s := range []Sender{SenderAI, SenderHuman, SenderSystem} {
		messages.WithLabelValues("outbound", string(s))
	}
	for _, r := range []WebhookResult{WebhookProcessed, WebhookDuplicate, WebhookIgnored, WebhookRejected, WebhookError} {
		webhookEvents.WithLabelValues(string(r))
	}
	for _, r := range []ReplyResult{ReplySent, ReplyEscalated, ReplyFailed, ReplyDropped, ReplyQuotaExceeded} {
		aiReplies.WithLabelValues(string(r))
	}
	for _, r := range []EscalationReason{EscalationTool, EscalationLLMError, EscalationOther} {
		aiEscalations.WithLabelValues(string(r))
	}
	for _, r := range []NotifyResult{NotifyActivated, NotifyFailed, NotifyPending, NotifyUnknown, NotifyVerifyError, NotifyIgnored} {
		billingNotify.WithLabelValues(string(r))
	}
	// relay_wa_devices is left out on purpose: until the first refresh it
	// has no series at all, rather than a 0 that the disconnect alert would
	// read as every number dropping at once after a restart.
}

// MessageInbound counts a customer message stored from the webhook.
func MessageInbound() {
	messages.WithLabelValues("inbound", string(SenderCustomer)).Inc()
}

// MessageOutbound counts a message that went out to WhatsApp.
func MessageOutbound(sender Sender) {
	messages.WithLabelValues("outbound", string(sender)).Inc()
}

// WebhookEvent counts one GoWA webhook event.
func WebhookEvent(result WebhookResult) {
	webhookEvents.WithLabelValues(string(result)).Inc()
}

// AIReply counts one AI reply run. took is observed only for a sent reply:
// the histogram answers "how long does a customer wait for the AI".
func AIReply(result ReplyResult, took time.Duration) {
	aiReplies.WithLabelValues(string(result)).Inc()
	if result == ReplySent {
		aiReplyDuration.Observe(took.Seconds())
	}
}

// AIEscalation counts one hand-off to a human.
func AIEscalation(reason EscalationReason) {
	aiEscalations.WithLabelValues(string(reason)).Inc()
}

// LLMInit starts one chain entry's counters at zero (see init).
func LLMInit(provider, model string) {
	for _, o := range []LLMOutcome{LLMOK, LLMError, LLMTimeout, LLMRateLimited, LLMSkippedCooldown} {
		llmRequests.WithLabelValues(provider, model, string(o))
	}
	llmTokens.WithLabelValues(provider, "prompt")
	llmTokens.WithLabelValues(provider, "completion")
}

// LLMAttempt counts one request actually sent to a chain entry and how long
// it took, whatever came back.
func LLMAttempt(provider, model string, outcome LLMOutcome, took time.Duration) {
	llmRequests.WithLabelValues(provider, model, string(outcome)).Inc()
	llmDuration.WithLabelValues(provider).Observe(took.Seconds())
}

// LLMCooldownSkip counts a chain entry a request passed over because the
// entry was cooling down. Nothing was sent, so no duration is observed.
func LLMCooldownSkip(provider, model string) {
	llmRequests.WithLabelValues(provider, model, string(LLMSkippedCooldown)).Inc()
}

// LLMChainFailure counts a request no chain entry could answer.
func LLMChainFailure() {
	llmChainFailures.Inc()
}

// LLMTokens adds the token usage a provider reported for one reply. Providers
// that report none leave both at zero, which adds nothing.
func LLMTokens(provider string, prompt, completion int) {
	if prompt > 0 {
		llmTokens.WithLabelValues(provider, "prompt").Add(float64(prompt))
	}
	if completion > 0 {
		llmTokens.WithLabelValues(provider, "completion").Add(float64(completion))
	}
}

// BillingCheckoutInit starts one plan's checkout counters at zero (see init).
func BillingCheckoutInit(plan string) {
	for _, r := range []CheckoutResult{CheckoutCreated, CheckoutGatewayError, CheckoutUnconfigured, CheckoutBadRequest} {
		billingCheckout.WithLabelValues(plan, string(r))
	}
}

// BillingCheckout counts one checkout attempt. plan must be a known plan id
// (or "unknown"), never the raw request value: the body is caller input, and
// a label taken from it would let anyone mint new series.
func BillingCheckout(plan string, result CheckoutResult) {
	billingCheckout.WithLabelValues(plan, string(result)).Inc()
}

// BillingNotify counts one iPaymu notification.
func BillingNotify(result NotifyResult) {
	billingNotify.WithLabelValues(string(result)).Inc()
}

// SetWADevices publishes the latest WhatsApp connection counts.
func SetWADevices(connected, disconnected int) {
	waDevices.WithLabelValues("connected").Set(float64(connected))
	waDevices.WithLabelValues("disconnected").Set(float64(disconnected))
}

// SetTenants publishes the latest workspace count.
func SetTenants(n int) {
	tenants.Set(float64(n))
}

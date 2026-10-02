import type { MessageTree } from '@/lib/i18n/types';

// Billing screens: /billing (with components/BillingPanel), /billing/success
// and /billing/failed. English is the source of truth: add keys here first,
// then mirror them in ../id/billing.ts.
export const billing = {
    page: {
        subtitle: 'Your current plan, usage limits, and upgrades.',
        loading: 'Loading plans…',
    },
    current: {
        plan: 'Current plan',
        // Nothing renews on its own: a payment buys a fixed 30-day period, and a
        // cancelled plan still runs to this date, so this is an end date.
        activeUntil: 'Active until {date}',
        // Subscription statuses other than 'active'; the raw value is never shown.
        status: {
            // Set when an iPaymu payment fails; the plan drops to Starter and
            // nothing is owed, so this must not read as a debt.
            pastDue: 'Last payment failed',
            cancelled: 'Cancelled',
            inactive: 'Not active',
        },
    },
    plans: {
        free: 'Free',
        mostPopular: 'Most popular',
        // The backend sends English taglines; these replace them for known plans.
        starter: { tagline: 'Try Relay with your personal WhatsApp.' },
        pro: { tagline: 'For small businesses running 1-3 WhatsApp numbers.' },
        business: { tagline: 'For teams and multiple locations.' },
    },
    features: {
        waNumbers: { one: '{shown} WhatsApp number', other: '{shown} WhatsApp numbers' },
        waNumbersUnlimited: 'Unlimited WhatsApp numbers',
        agents: { one: '{shown} AI agent', other: '{shown} AI agents' },
        agentsUnlimited: 'Unlimited AI agents',
        conversations: { one: '{shown} conversation/mo', other: '{shown} conversations/mo' },
        conversationsUnlimited: 'Unlimited conversations/mo',
        customTools: 'Custom tools',
        googleIntegrations: 'Google Workspace integrations',
        routing: 'Route chats across agents',
        comingSoon: 'coming soon',
    },
    actions: {
        downgrade: 'Downgrade',
        downgradeLater: 'Downgrade support coming later',
        redirecting: 'Redirecting…',
        upgradeTo: 'Upgrade to {plan}',
    },
    footer: {
        processedBy: "Payments are processed by iPaymu. You'll be redirected to complete the transaction.",
    },
    toast: {
        loadFailed: 'Could not load billing',
    },
    checkoutErrors: {
        unconfigured: "Payments aren't available right now. Please contact support.",
        gatewayUnavailable: "We couldn't open the payment page right now. Please contact support.",
        notPurchasable: 'That plan cannot be purchased.',
        generic: 'Could not start checkout. Try again.',
    },
    success: {
        title: 'Payment successful',
        confirming: 'Confirming payment…',
        // {plan} can be Pro or Business, so don't name a tier here.
        unlocked: "You're on the <b>{plan}</b> plan. All its features are now unlocked.",
        waiting: 'Waiting for iPaymu to confirm your payment. This usually takes a few seconds.',
        goToInbox: 'Go to Inbox',
    },
    failed: {
        title: 'Payment not completed',
        body: "You cancelled or the payment didn't go through. Nothing was charged.",
        tryAgain: 'Try again',
        backToInbox: 'Back to inbox',
    },
} satisfies MessageTree;

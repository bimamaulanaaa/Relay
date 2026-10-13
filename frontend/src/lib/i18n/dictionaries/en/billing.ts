import type { MessageTree } from '@/lib/i18n/types';

// Billing screens: /billing (with components/BillingPanel), /billing/success
// and /billing/failed. English is the source of truth: add keys here first,
// then mirror them in ../id/billing.ts.
export const billing = {
    page: {
        subtitle: 'Your current plan, usage limits, and upgrades.',
        loading: 'Loading plans…',
        loadError: "We couldn't load your plan or the plan list.",
    },
    current: {
        plan: 'Current plan',
        planLabel: 'Plan',
        priceLabel: 'Price',
        endLabel: 'Active until',
        // Nothing renews on its own: a payment buys a fixed 30-day period, and a
        // cancelled plan still runs to this date, so this is an end date.
        activeUntil: 'Active until {date}',
        // Subscription statuses other than 'active'; the raw value is never shown.
        // Notice in the current-plan card while the status is past_due. The
        // backend then serves Starter ({plan}), and nothing is owed.
        pastDue: {
            title: "Your last payment didn't go through",
            body: "You're on the {plan} plan and owe nothing. To upgrade, choose a plan below and pay again.",
        },
        status: {
            // Set when an iPaymu payment fails; the plan drops to Starter and
            // nothing is owed, so this must not read as a debt.
            pastDue: 'Last payment failed',
            cancelled: 'Cancelled',
            inactive: 'Not active',
        },
    },
    plans: {
        heading: 'Compare plans',
        free: 'Free',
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
        // Screen-reader suffix on a feature the plan doesn't include.
        notIncluded: 'not included',
        // While integrations are switched off (INTEGRATIONS_ENABLED), one muted line per plan.
        comingSoon: {
            both: 'Coming soon: custom tools and Google Workspace integrations',
            customTools: 'Coming soon: custom tools',
            google: 'Coming soon: Google Workspace integrations',
        },
    },
    actions: {
        downgrade: 'Downgrade',
        downgradeLater: "Switching to a lower plan isn't available yet.",
        currentNote: "You're on this plan.",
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
        // Not "all features unlocked": some plan features are still coming soon.
        unlocked: 'Your <b>{plan}</b> plan is now active.',
        waiting: 'Waiting for iPaymu to confirm your payment. This usually takes a few seconds.',
        checking: 'Checking payment status…',
        slow: "iPaymu hasn't confirmed the payment yet. If you completed it, check again in a moment.",
        checkAgain: 'Check again',
        goToInbox: 'Go to Inbox',
    },
    failed: {
        title: 'Payment not completed',
        body: "You cancelled or the payment didn't go through. Nothing was charged.",
        tryAgain: 'Try again',
        backToInbox: 'Back to inbox',
    },
    // The header on /billing/success and /billing/failed.
    result: {
        homeLink: 'Relay home',
    },
} satisfies MessageTree;

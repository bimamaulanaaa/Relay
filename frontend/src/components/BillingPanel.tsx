'use client';

// Plan picker + current subscription, rendered by /billing. `autoCheckout` is
// the ?checkout=<plan> deep link the public pricing section sends visitors
// through (via /login?next=…) so they land straight in payment.

import { useEffect, useId, useRef, useState, type ReactNode } from 'react';
import Link from 'next/link';
import { Check, Clock, ExternalLink, Minus } from 'lucide-react';
import api from '@/lib/api';
import { INTEGRATIONS_ENABLED } from '@/lib/features';
import { toast } from '@/lib/toast';
import { useI18n, useT } from '@/lib/i18n/client';
import { translate } from '@/lib/i18n/translate';
import type { TKey } from '@/lib/i18n/types';
import { Badge, Button, Card, CardBody, CardFooter, CardHeader, Notice, Spinner, buttonClasses, type Tone } from '@/components/ui';

type Plan = {
    id: 'starter' | 'pro' | 'business';
    name: string;
    tagline: string;
    price_idr: number;
    max_wa_numbers: number;
    max_agents: number;
    max_conversations_monthly: number;
    max_team_seats: number;
    http_tools: boolean;
    google_integrations: boolean;
    orchestration: boolean;
    analytics_days: number;
    backup_retention_days: number;
    featured?: boolean;
};

type Sub = {
    plan: Plan;
    status: string;
    current_period_end?: string;
};

// The backend only sends English taglines, so known plans get ours and a plan
// added later falls back to the backend's copy until it has keys.
const TAGLINE_KEY: Record<string, TKey<'billing'>> = {
    starter: 'plans.starter.tagline',
    pro: 'plans.pro.tagline',
    business: 'plans.business.tagline',
};

// The backend's non-active statuses; an unknown one reads as "not active"
// rather than showing the raw value.
const STATUS_KEY: Record<string, TKey<'billing'>> = {
    past_due: 'current.status.pastDue',
    cancelled: 'current.status.cancelled',
};

// A failed last payment is worth a look; cancelled or unknown is just a fact.
const STATUS_TONE: Record<string, Tone> = {
    active: 'success',
    past_due: 'warning',
};

const CHECKOUT_ERROR_KEY: Record<string, TKey<'billing'>> = {
    billing_unconfigured: 'checkoutErrors.unconfigured',
    // 502 from our API: iPaymu rejected the request (bad creds,
    // un-whitelisted server IP, gateway down). Retrying won't help.
    payment_gateway_unavailable: 'checkoutErrors.gatewayUnavailable',
    plan_not_purchasable: 'checkoutErrors.notPurchasable',
};

export default function BillingPanel({ autoCheckout }: { autoCheckout?: string | null }) {
    const t = useT('billing');
    const tc = useT('common');
    const { formatDate, formatNumber, formatCurrency } = useI18n();
    const plansHeadingId = useId();
    const [plans, setPlans] = useState<Plan[]>([]);
    const [sub, setSub] = useState<Sub | null>(null);
    const [loading, setLoading] = useState(true);
    const [checkingOut, setCheckingOut] = useState<string | null>(null);
    // Guards the deep-link auto-start so a failed checkout doesn't re-fire on
    // every render (and so React 18's double-effect doesn't charge twice).
    const autoStarted = useRef(false);

    useEffect(() => {
        Promise.all([
            api.get<{ plans: Plan[] }>('/billing/plans'),
            api.get<Sub>('/billing/subscription'),
        ])
            .then(([p, s]) => { setPlans(p.data.plans); setSub(s.data); })
            // translate() rather than t so a language switch doesn't refetch.
            .catch(() => toast.error(translate('billing.toast.loadFailed')))
            .finally(() => setLoading(false));
    }, []);

    // Deep link from the public pricing page: start that plan's checkout as soon
    // as we know the plan is real and the tenant isn't already on it.
    useEffect(() => {
        if (loading || autoStarted.current || !autoCheckout) return;
        const target = plans.find(p => p.id === autoCheckout);
        if (!target || target.price_idr === 0) return;
        if (sub?.plan.id === autoCheckout) return;
        autoStarted.current = true;
        // Drop ?checkout= before leaving for iPaymu. Otherwise pressing Back on
        // iPaymu's page reloads /billing?checkout=<plan>, which auto-starts a
        // fresh checkout and bounces the user straight back — a loop that also
        // opens a new payment session every time.
        window.history.replaceState(window.history.state, '', window.location.pathname);
        checkout(autoCheckout);
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [loading, plans, sub, autoCheckout]);

    // Coming back with Back can restore this page from the bfcache with
    // checkingOut still set, leaving every upgrade button disabled on
    // "Redirecting…". Clear it whenever the page is shown from that cache.
    useEffect(() => {
        const onShow = (e: PageTransitionEvent) => { if (e.persisted) setCheckingOut(null); };
        window.addEventListener('pageshow', onShow);
        return () => window.removeEventListener('pageshow', onShow);
    }, []);

    const checkout = async (planId: string) => {
        setCheckingOut(planId);
        try {
            const res = await api.post<{ redirect_url: string }>('/billing/checkout', { plan: planId });
            // Send the user to iPaymu's hosted checkout in the same tab —
            // they'll come back to /billing/success or /billing/failed.
            window.location.href = res.data.redirect_url;
        } catch (err: any) {
            const code = err.response?.data?.error;
            toast.error(t(CHECKOUT_ERROR_KEY[code] ?? 'checkoutErrors.generic'));
            setCheckingOut(null);
        }
    };

    if (loading) {
        return <Spinner label={t('page.loading')} />;
    }

    // Both requests failed together (the toast already said so); without data
    // there is nothing to compare, so say it in place and offer a reload.
    if (!sub && plans.length === 0) {
        return (
            <Notice
                tone="danger"
                action={<Button size="sm" onClick={() => window.location.reload()}>{tc('actions.retry')}</Button>}
            >
                {t('page.loadError')}
            </Notice>
        );
    }

    const currentPlanId = sub?.plan.id || 'starter';
    const currentPrice = plans.find(p => p.id === currentPlanId)?.price_idr ?? 0;
    // One primary per screen: the first paid plan above the one the tenant is on.
    const nextPlanId = plans.find(p => p.price_idr > currentPrice && p.id !== currentPlanId)?.id;

    const formatPrice = (n: number) => (n === 0 ? t('plans.free') : formatCurrency(n));
    // Unlimited (-1) gets its own sentence: Indonesian puts "tanpa batas" after
    // the noun, and plural rules would read -1 as singular in English.
    const formatLimit = (n: number, key: TKey<'billing'>, unlimitedKey: TKey<'billing'>) =>
        n < 0 ? t(unlimitedKey) : t(key, { count: n, shown: formatNumber(n) });

    // While integrations are switched off the plan flags are aspirational: they
    // go on one muted "coming soon" line instead of the feature list.
    const comingSoonKey = (p: Plan): TKey<'billing'> | null => {
        if (INTEGRATIONS_ENABLED) return null;
        if (p.http_tools && p.google_integrations) return 'features.comingSoon.both';
        if (p.http_tools) return 'features.comingSoon.customTools';
        if (p.google_integrations) return 'features.comingSoon.google';
        return null;
    };

    return (
        <div className="space-y-6">
            {sub && (
                <Card>
                    <CardHeader title={t('current.plan')} />
                    <CardBody className="space-y-4">
                        {/* A failed payment never creates a debt (plans are one-off 30-day
                            periods), so the notice says where that leaves the owner and
                            what to do: pay again from a plan below, or ask us. */}
                        {sub.status === 'past_due' && (
                            <Notice
                                tone="warning"
                                title={t('current.pastDue.title')}
                                action={
                                    <Link href="/contact" className={buttonClasses({ size: 'sm' })}>
                                        {tc('links.contact')}
                                    </Link>
                                }
                            >
                                {t('current.pastDue.body', { plan: sub.plan.name })}
                            </Notice>
                        )}
                        <dl className="grid gap-4 sm:grid-cols-3">
                            <div>
                                <dt className="text-xs text-ink-soft">{t('current.planLabel')}</dt>
                                <dd className="mt-1 flex flex-wrap items-center gap-2">
                                    <span className="text-base font-semibold text-ink">{sub.plan.name}</span>
                                    <Badge tone={STATUS_TONE[sub.status] ?? 'neutral'}>
                                        {sub.status === 'active'
                                            ? tc('status.active')
                                            : t(STATUS_KEY[sub.status] ?? 'current.status.inactive')}
                                    </Badge>
                                </dd>
                            </div>
                            <div>
                                <dt className="text-xs text-ink-soft">{t('current.priceLabel')}</dt>
                                <dd className="mt-1 flex items-baseline gap-1 text-base text-ink tabular-nums">
                                    <span>{formatPrice(sub.plan.price_idr)}</span>
                                    {sub.plan.price_idr > 0 && <span className="text-sm text-ink-soft">{tc('units.perMonth')}</span>}
                                </dd>
                            </div>
                            {sub.current_period_end && sub.plan.id !== 'starter' && (
                                <div>
                                    <dt className="text-xs text-ink-soft">{t('current.endLabel')}</dt>
                                    <dd className="mt-1 text-base text-ink tabular-nums">{formatDate(sub.current_period_end)}</dd>
                                </div>
                            )}
                        </dl>
                    </CardBody>
                </Card>
            )}

            <section aria-labelledby={plansHeadingId}>
                <h2 id={plansHeadingId} className="text-base font-semibold text-ink">{t('plans.heading')}</h2>
                <ul className="mt-3 grid gap-4 lg:grid-cols-3">
                    {plans.map(p => {
                        const isCurrent = p.id === currentPlanId;
                        const soon = comingSoonKey(p);
                        // Shown in the list only when integrations are live; otherwise on the "coming soon" line.
                        const integrationRows: { key: TKey<'billing'>; on: boolean }[] = INTEGRATIONS_ENABLED
                            ? [
                                { key: 'features.customTools', on: p.http_tools },
                                { key: 'features.googleIntegrations', on: p.google_integrations },
                            ]
                            : [];
                        return (
                            <li key={p.id} className="flex">
                                <Card className="flex w-full flex-col">
                                    <CardBody className="flex flex-1 flex-col">
                                        <div className="flex flex-wrap items-center gap-2">
                                            <h3 className="text-lg font-semibold text-ink">{p.name}</h3>
                                            {isCurrent && <Badge tone="primary">{t('current.plan')}</Badge>}
                                        </div>
                                        {/* Two lines reserved side by side, so the prices line up across plans. */}
                                        <p className="mt-1 text-sm text-ink-soft lg:min-h-10">
                                            {TAGLINE_KEY[p.id] ? t(TAGLINE_KEY[p.id]) : p.tagline}
                                        </p>
                                        <p className="mt-4 flex items-baseline gap-1">
                                            <span className="text-2xl font-semibold text-ink tabular-nums">{formatPrice(p.price_idr)}</span>
                                            {p.price_idr > 0 && <span className="text-sm text-ink-soft">{tc('units.perMonth')}</span>}
                                        </p>
                                        <ul className="mt-4 flex-1 space-y-2 border-t pt-4 text-sm">
                                            <Feature on>{formatLimit(p.max_wa_numbers, 'features.waNumbers', 'features.waNumbersUnlimited')}</Feature>
                                            <Feature on>{formatLimit(p.max_agents, 'features.agents', 'features.agentsUnlimited')}</Feature>
                                            <Feature on>{formatLimit(p.max_conversations_monthly, 'features.conversations', 'features.conversationsUnlimited')}</Feature>
                                            <Feature on={p.orchestration} offLabel={t('features.notIncluded')}>{t('features.routing')}</Feature>
                                            {integrationRows.map(r => (
                                                <Feature key={r.key} on={r.on} offLabel={t('features.notIncluded')}>{t(r.key)}</Feature>
                                            ))}
                                        </ul>
                                        {soon && (
                                            <p className="mt-4 flex items-start gap-2 text-sm text-ink-soft">
                                                <Clock aria-hidden className="mt-0.5 size-4 shrink-0" />
                                                <span>{t(soon)}</span>
                                            </p>
                                        )}
                                    </CardBody>
                                    <CardFooter>
                                        {isCurrent ? (
                                            <p className="w-full text-sm text-ink-soft">{t('actions.currentNote')}</p>
                                        ) : p.price_idr === 0 ? (
                                            <div className="w-full space-y-2">
                                                <Button fullWidth disabled>{t('actions.downgrade')}</Button>
                                                <p className="text-sm text-ink-soft">{t('actions.downgradeLater')}</p>
                                            </div>
                                        ) : (
                                            <Button
                                                variant={p.id === nextPlanId ? 'primary' : 'secondary'}
                                                fullWidth
                                                loading={checkingOut === p.id}
                                                disabled={checkingOut !== null && checkingOut !== p.id}
                                                trailingIcon={checkingOut === p.id ? undefined : <ExternalLink />}
                                                onClick={() => checkout(p.id)}
                                            >
                                                {checkingOut === p.id ? t('actions.redirecting') : t('actions.upgradeTo', { plan: p.name })}
                                            </Button>
                                        )}
                                    </CardFooter>
                                </Card>
                            </li>
                        );
                    })}
                </ul>
                <p className="mt-4 text-sm text-ink-soft">{t('footer.processedBy')}</p>
            </section>
        </div>
    );
}

// One row of a plan's feature list. A feature the plan lacks stays in the list
// (so plans compare line by line) but is muted and named as missing for screen readers.
function Feature({ on, offLabel, children }: { on: boolean; offLabel?: string; children: ReactNode }) {
    return (
        <li className={on ? 'flex items-start gap-2 text-ink' : 'flex items-start gap-2 text-ink-soft'}>
            {on
                ? <Check aria-hidden className="mt-0.5 size-4 shrink-0 text-ink-soft" />
                : <Minus aria-hidden className="mt-0.5 size-4 shrink-0 text-ink-faint" />}
            <span>
                {children}
                {!on && offLabel && <span className="sr-only"> ({offLabel})</span>}
            </span>
        </li>
    );
}

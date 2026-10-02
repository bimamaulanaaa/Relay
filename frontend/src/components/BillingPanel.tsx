'use client';

// Plan picker + current subscription, rendered by /billing. `autoCheckout` is
// the ?checkout=<plan> deep link the public pricing section sends visitors
// through (via /login?next=…) so they land straight in payment.

import { useEffect, useRef, useState } from 'react';
import { CreditCard, Check, ExternalLink, Loader2 } from 'lucide-react';
import api from '@/lib/api';
import { INTEGRATIONS_ENABLED } from '@/lib/features';
import { toast } from '@/lib/toast';
import { useI18n, useT } from '@/lib/i18n/client';
import { translate } from '@/lib/i18n/translate';
import type { TKey } from '@/lib/i18n/types';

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
        return <div className="text-ink-soft flex items-center gap-2"><Loader2 className="w-4 h-4 animate-spin" /> {t('page.loading')}</div>;
    }

    const currentPlanId = sub?.plan.id || 'starter';

    const formatPrice = (n: number) => (n === 0 ? t('plans.free') : formatCurrency(n));
    // Unlimited (-1) gets its own sentence: Indonesian puts "tanpa batas" after
    // the noun, and plural rules would read -1 as singular in English.
    const formatLimit = (n: number, key: TKey<'billing'>, unlimitedKey: TKey<'billing'>) =>
        n < 0 ? t(unlimitedKey) : t(key, { count: n, shown: formatNumber(n) });

    return (
        <div className="space-y-6">
            {/* Current subscription banner */}
            {sub && (
                <div className="bg-surface border border-surface-border rounded-2xl shadow-sm p-6 flex items-center justify-between">
                    <div>
                        <div className="text-xs font-bold text-ink-soft uppercase tracking-widest">{t('current.plan')}</div>
                        <div className="text-2xl font-bold text-ink mt-1">{sub.plan.name}</div>
                        {sub.status !== 'active' && (
                            <div className="text-xs text-amber-600 font-semibold mt-1">
                                {t(STATUS_KEY[sub.status] ?? 'current.status.inactive')}
                            </div>
                        )}
                        {sub.current_period_end && sub.plan.id !== 'starter' && (
                            <div className="text-xs text-ink-soft mt-1">
                                {t('current.activeUntil', { date: formatDate(sub.current_period_end) })}
                            </div>
                        )}
                    </div>
                    <CreditCard className="w-8 h-8 text-brand-500" />
                </div>
            )}

            {/* Plan cards */}
            <div className="grid gap-4 md:grid-cols-3">
                {plans.map(p => {
                    const isCurrent = p.id === currentPlanId;
                    return (
                        <div
                            key={p.id}
                            className={
                                'relative bg-surface border-2 rounded-2xl p-6 flex flex-col transition-all ' +
                                (p.featured
                                    ? 'border-brand-500 shadow-lg shadow-brand-500/10'
                                    : 'border-surface-border')
                            }
                        >
                            {p.featured && (
                                <span className="absolute -top-2.5 left-1/2 -translate-x-1/2 bg-brand-500 text-white text-[10px] font-bold px-2.5 py-0.5 rounded-full uppercase tracking-widest">
                                    {t('plans.mostPopular')}
                                </span>
                            )}
                            <div className="mb-4">
                                <h3 className="text-lg font-bold text-ink">{p.name}</h3>
                                <p className="text-xs text-ink-soft mt-1 leading-relaxed">{TAGLINE_KEY[p.id] ? t(TAGLINE_KEY[p.id]) : p.tagline}</p>
                            </div>
                            <div className="mb-5">
                                <div className="text-3xl font-bold text-ink tracking-tight">{formatPrice(p.price_idr)}</div>
                                {p.price_idr > 0 && <div className="text-xs text-ink-soft">{tc('units.perMonth')}</div>}
                            </div>
                            <ul className="space-y-2 text-xs text-ink flex-1 mb-5">
                                <li className="flex items-start gap-2"><Check className="w-3.5 h-3.5 text-emerald-500 mt-0.5 shrink-0" /> {formatLimit(p.max_wa_numbers, 'features.waNumbers', 'features.waNumbersUnlimited')}</li>
                                <li className="flex items-start gap-2"><Check className="w-3.5 h-3.5 text-emerald-500 mt-0.5 shrink-0" /> {formatLimit(p.max_agents, 'features.agents', 'features.agentsUnlimited')}</li>
                                <li className="flex items-start gap-2"><Check className="w-3.5 h-3.5 text-emerald-500 mt-0.5 shrink-0" /> {formatLimit(p.max_conversations_monthly, 'features.conversations', 'features.conversationsUnlimited')}</li>
                                {/* While integrations are switched off the plan flags are aspirational: show
                                    them as coming soon rather than a green check on the page people pay from. */}
                                <li className="flex items-start gap-2"><Check className={'w-3.5 h-3.5 mt-0.5 shrink-0 ' + (INTEGRATIONS_ENABLED && p.http_tools ? 'text-emerald-500' : 'text-ink-faint')} /> {t('features.customTools')}{!INTEGRATIONS_ENABLED && p.http_tools && <span className="text-ink-soft"> · {t('features.comingSoon')}</span>}</li>
                                <li className="flex items-start gap-2"><Check className={'w-3.5 h-3.5 mt-0.5 shrink-0 ' + (INTEGRATIONS_ENABLED && p.google_integrations ? 'text-emerald-500' : 'text-ink-faint')} /> {t('features.googleIntegrations')}{!INTEGRATIONS_ENABLED && p.google_integrations && <span className="text-ink-soft"> · {t('features.comingSoon')}</span>}</li>
                                <li className="flex items-start gap-2"><Check className={'w-3.5 h-3.5 mt-0.5 shrink-0 ' + (p.orchestration ? 'text-emerald-500' : 'text-ink-faint')} /> {t('features.routing')}</li>
                            </ul>
                            {isCurrent ? (
                                <button
                                    disabled
                                    className="w-full py-2.5 px-4 bg-surface-muted border border-surface-border text-ink-soft font-semibold rounded-lg text-sm cursor-not-allowed"
                                >
                                    {t('current.plan')}
                                </button>
                            ) : p.price_idr === 0 ? (
                                <button
                                    disabled
                                    className="w-full py-2.5 px-4 bg-surface-muted border border-surface-border text-ink-soft font-semibold rounded-lg text-sm cursor-not-allowed"
                                    title={t('actions.downgradeLater')}
                                >
                                    {t('actions.downgrade')}
                                </button>
                            ) : (
                                <button
                                    onClick={() => checkout(p.id)}
                                    disabled={checkingOut !== null}
                                    className={
                                        'w-full py-2.5 px-4 font-semibold rounded-lg text-sm inline-flex items-center justify-center gap-2 transition-colors ' +
                                        (p.featured
                                            ? 'bg-brand-500 hover:bg-brand-600 text-white'
                                            : 'bg-surface border border-surface-border hover:bg-surface-muted text-ink')
                                    }
                                >
                                    {checkingOut === p.id
                                        ? <><Loader2 className="w-4 h-4 animate-spin" /> {t('actions.redirecting')}</>
                                        : <>{t('actions.upgradeTo', { plan: p.name })} <ExternalLink className="w-3.5 h-3.5" /></>}
                                </button>
                            )}
                        </div>
                    );
                })}
            </div>

            <p className="text-xs text-ink-soft text-center pt-2">
                {t('footer.processedBy')}
            </p>
        </div>
    );
}

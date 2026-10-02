'use client';

// Plan picker + current subscription, rendered by /billing. `autoCheckout` is
// the ?checkout=<plan> deep link the public pricing section sends visitors
// through (via /login?next=…) so they land straight in payment.

import { useEffect, useRef, useState } from 'react';
import { CreditCard, Check, ExternalLink, Loader2 } from 'lucide-react';
import api from '@/lib/api';
import { toast } from '@/lib/toast';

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

function formatIDR(n: number): string {
    if (n === 0) return 'Free';
    return 'Rp ' + n.toLocaleString('id-ID');
}

function formatLimit(n: number): string {
    return n < 0 ? 'Unlimited' : n.toLocaleString('id-ID');
}

export default function BillingPanel({ autoCheckout }: { autoCheckout?: string | null }) {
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
            .catch(() => toast.error('Could not load billing'))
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
            const msg =
                code === 'billing_unconfigured'
                    ? 'Payments are not configured on this server yet.'
                : code === 'payment_gateway_unavailable'
                    // 502 from our API: iPaymu rejected the request (bad creds,
                    // un-whitelisted server IP, gateway down). Retrying won't help.
                    ? 'The payment gateway rejected the request. Please contact support.'
                : code === 'plan_not_purchasable'
                    ? 'That plan cannot be purchased.'
                    : 'Could not start checkout. Try again.';
            toast.error(msg);
            setCheckingOut(null);
        }
    };

    if (loading) {
        return <div className="text-ink-soft flex items-center gap-2"><Loader2 className="w-4 h-4 animate-spin" /> Loading plans…</div>;
    }

    const currentPlanId = sub?.plan.id || 'starter';

    return (
        <div className="space-y-6">
            {/* Current subscription banner */}
            {sub && (
                <div className="bg-surface border border-surface-border rounded-2xl shadow-sm p-6 flex items-center justify-between">
                    <div>
                        <div className="text-xs font-bold text-ink-soft uppercase tracking-widest">Current plan</div>
                        <div className="text-2xl font-bold text-ink mt-1">{sub.plan.name}</div>
                        {sub.status !== 'active' && (
                            <div className="text-xs text-amber-600 font-semibold mt-1 capitalize">{sub.status}</div>
                        )}
                        {sub.current_period_end && sub.plan.id !== 'starter' && (
                            <div className="text-xs text-ink-soft mt-1">
                                Renews on {new Date(sub.current_period_end).toLocaleDateString('id-ID', { year: 'numeric', month: 'long', day: 'numeric' })}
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
                                    Most popular
                                </span>
                            )}
                            <div className="mb-4">
                                <h3 className="text-lg font-bold text-ink">{p.name}</h3>
                                <p className="text-xs text-ink-soft mt-1 leading-relaxed">{p.tagline}</p>
                            </div>
                            <div className="mb-5">
                                <div className="text-3xl font-bold text-ink tracking-tight">{formatIDR(p.price_idr)}</div>
                                {p.price_idr > 0 && <div className="text-xs text-ink-soft">per month</div>}
                            </div>
                            <ul className="space-y-2 text-xs text-ink flex-1 mb-5">
                                <li className="flex items-start gap-2"><Check className="w-3.5 h-3.5 text-emerald-500 mt-0.5 shrink-0" /> {formatLimit(p.max_wa_numbers)} WhatsApp number{p.max_wa_numbers === 1 ? '' : 's'}</li>
                                <li className="flex items-start gap-2"><Check className="w-3.5 h-3.5 text-emerald-500 mt-0.5 shrink-0" /> {formatLimit(p.max_agents)} AI agent{p.max_agents === 1 ? '' : 's'}</li>
                                <li className="flex items-start gap-2"><Check className="w-3.5 h-3.5 text-emerald-500 mt-0.5 shrink-0" /> {formatLimit(p.max_conversations_monthly)} conversations/mo</li>
                                <li className="flex items-start gap-2"><Check className={'w-3.5 h-3.5 mt-0.5 shrink-0 ' + (p.http_tools ? 'text-emerald-500' : 'text-ink-faint')} /> Custom tools</li>
                                <li className="flex items-start gap-2"><Check className={'w-3.5 h-3.5 mt-0.5 shrink-0 ' + (p.google_integrations ? 'text-emerald-500' : 'text-ink-faint')} /> Google Workspace integrations</li>
                                <li className="flex items-start gap-2"><Check className={'w-3.5 h-3.5 mt-0.5 shrink-0 ' + (p.orchestration ? 'text-emerald-500' : 'text-ink-faint')} /> Orchestration mode</li>
                            </ul>
                            {isCurrent ? (
                                <button
                                    disabled
                                    className="w-full py-2.5 px-4 bg-surface-muted border border-surface-border text-ink-soft font-semibold rounded-lg text-sm cursor-not-allowed"
                                >
                                    Current plan
                                </button>
                            ) : p.price_idr === 0 ? (
                                <button
                                    disabled
                                    className="w-full py-2.5 px-4 bg-surface-muted border border-surface-border text-ink-soft font-semibold rounded-lg text-sm cursor-not-allowed"
                                    title="Downgrade support coming later"
                                >
                                    Downgrade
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
                                        ? <><Loader2 className="w-4 h-4 animate-spin" /> Redirecting…</>
                                        : <>Upgrade to {p.name} <ExternalLink className="w-3.5 h-3.5" /></>}
                                </button>
                            )}
                        </div>
                    );
                })}
            </div>

            <p className="text-xs text-ink-soft text-center pt-2">
                Payments are processed by iPaymu. You&apos;ll be redirected to complete the transaction.
            </p>
        </div>
    );
}

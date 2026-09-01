'use client';

import { Suspense, useEffect, useRef, useState } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import { sendPasswordResetEmail, signOut } from 'firebase/auth';
import { User, Building2, ShieldAlert, Trash2, PowerOff, KeyRound, LogOut, Save, Loader2, CreditCard, Check, ExternalLink } from 'lucide-react';
import Sidebar from '@/components/Sidebar';
import api from '@/lib/api';
import { auth } from '@/lib/firebase';
import { toast, confirmDialog } from '@/lib/toast';

type Tab = 'profile' | 'workspace' | 'billing' | 'security';

type Me = {
    agent: { id: string; name: string; email: string; role: string };
    workspace: { id: string; name: string; slug: string; language?: string; timezone?: string };
};

// Kept small and human-labelled. Add more when a real customer asks.
const LANGUAGES = [
    { value: 'en', label: 'English' },
    { value: 'id', label: 'Bahasa Indonesia' },
    { value: 'auto', label: 'Match customer' },
];

// Small curated list — anything else can be typed later. Jakarta first because
// staging users are Indonesian.
const TIMEZONES = [
    'Asia/Jakarta',
    'Asia/Makassar',
    'Asia/Jayapura',
    'Asia/Singapore',
    'Asia/Kuala_Lumpur',
    'UTC',
];

// useSearchParams() opts this page out of static generation, and Next.js wants a
// Suspense boundary around it during the build's page-info pass.
export default function SettingsPage() {
    return (
        <Suspense fallback={null}>
            <Settings />
        </Suspense>
    );
}

function Settings() {
    const router = useRouter();
    const searchParams = useSearchParams();
    // Deep links from the public pricing section land here as
    // ?tab=billing&checkout=<plan> so the visitor goes straight into payment.
    const requestedTab = searchParams.get('tab');
    const autoCheckout = searchParams.get('checkout');
    const [tab, setTab] = useState<Tab>(
        requestedTab === 'billing' || requestedTab === 'workspace' || requestedTab === 'security'
            ? (requestedTab as Tab)
            : 'profile'
    );
    const [me, setMe] = useState<Me | null>(null);
    const [loading, setLoading] = useState(true);

    useEffect(() => {
        api.get('/auth/me')
            .then(res => setMe(res.data))
            .catch(() => toast.error('Failed to load settings'))
            .finally(() => setLoading(false));
    }, []);

    if (loading || !me) {
        return (
            <div className="flex min-h-screen bg-surface-muted">
                <Sidebar />
                <main className="flex-1 flex items-center justify-center text-ink-soft">
                    <Loader2 className="w-5 h-5 animate-spin mr-2" /> Loading settings…
                </main>
            </div>
        );
    }

    const TABS: { id: Tab; label: string; icon: typeof User }[] = [
        { id: 'profile', label: 'Profile', icon: User },
        { id: 'workspace', label: 'Workspace', icon: Building2 },
        { id: 'billing', label: 'Billing', icon: CreditCard },
        { id: 'security', label: 'Data & Security', icon: ShieldAlert },
    ];

    return (
        <div className="flex min-h-screen bg-surface-muted">
            <Sidebar />
            <main className="flex-1 p-8 overflow-y-auto">
                <div className="max-w-3xl mx-auto">
                    <header className="mb-6">
                        <h1 className="text-3xl font-bold tracking-tight text-ink">Settings</h1>
                        <p className="text-sm text-ink-soft mt-1 font-medium">Manage your profile, workspace, and data.</p>
                    </header>

                    <div className="flex gap-1 bg-surface border border-surface-border rounded-xl p-1 mb-6 w-fit">
                        {TABS.map(t => (
                            <button
                                key={t.id}
                                onClick={() => setTab(t.id)}
                                className={
                                    'px-4 py-2 text-sm font-semibold rounded-lg transition-all inline-flex items-center gap-2 ' +
                                    (tab === t.id
                                        ? 'bg-brand-500 text-white shadow-sm'
                                        : 'text-ink-soft hover:text-ink hover:bg-surface-muted')
                                }
                            >
                                <t.icon className="w-4 h-4" />
                                {t.label}
                            </button>
                        ))}
                    </div>

                    {tab === 'profile' && <ProfileTab me={me} onUpdate={setMe} onSignOut={() => handleSignOut(router)} />}
                    {tab === 'workspace' && <WorkspaceTab me={me} onUpdate={setMe} />}
                    {tab === 'billing' && <BillingTab autoCheckout={autoCheckout} />}
                    {tab === 'security' && <SecurityTab onDeleteWorkspace={() => handleSignOut(router)} />}
                </div>
            </main>
        </div>
    );
}

async function handleSignOut(router: ReturnType<typeof useRouter>) {
    try { await signOut(auth); } catch { /* ignore */ }
    router.push('/login');
}

// ─── Profile ────────────────────────────────────────────────────────────────

function ProfileTab({ me, onUpdate, onSignOut }: { me: Me; onUpdate: (m: Me) => void; onSignOut: () => void }) {
    const [name, setName] = useState(me.agent.name);
    const [saving, setSaving] = useState(false);
    const [resetSent, setResetSent] = useState(false);

    const saveName = async () => {
        const trimmed = name.trim();
        if (!trimmed || trimmed === me.agent.name) return;
        setSaving(true);
        try {
            await api.patch('/auth/me', { name: trimmed });
            onUpdate({ ...me, agent: { ...me.agent, name: trimmed } });
            toast.success('Profile updated');
        } catch {
            toast.error('Could not update profile');
        } finally {
            setSaving(false);
        }
    };

    const sendReset = async () => {
        try {
            await sendPasswordResetEmail(auth, me.agent.email);
            setResetSent(true);
            toast.success('Password reset email sent');
        } catch {
            toast.error('Could not send reset email');
        }
    };

    return (
        <div className="space-y-6">
            <Card title="Profile" subtitle="Your personal account details.">
                <Field label="Full name">
                    <input
                        value={name}
                        onChange={e => setName(e.target.value)}
                        className="w-full px-3.5 py-2.5 bg-surface border border-surface-border rounded-lg text-ink focus:ring-2 focus:ring-brand-200 focus:border-brand-400 focus:outline-none"
                    />
                </Field>
                <Field label="Email">
                    <input
                        value={me.agent.email}
                        disabled
                        className="w-full px-3.5 py-2.5 bg-surface-muted border border-surface-border rounded-lg text-ink-soft cursor-not-allowed"
                    />
                    <p className="text-[11px] text-ink-soft mt-1">Managed by your sign-in account. Contact support to change.</p>
                </Field>
                <div className="flex justify-end pt-2">
                    <button
                        onClick={saveName}
                        disabled={saving || name.trim() === me.agent.name || !name.trim()}
                        className="px-4 py-2 bg-brand-500 hover:bg-brand-600 disabled:opacity-50 disabled:cursor-not-allowed text-white font-semibold rounded-lg text-sm inline-flex items-center gap-2"
                    >
                        {saving ? <Loader2 className="w-4 h-4 animate-spin" /> : <Save className="w-4 h-4" />}
                        Save changes
                    </button>
                </div>
            </Card>

            <Card title="Security" subtitle="Password and session.">
                <div className="flex items-center justify-between py-2">
                    <div>
                        <div className="text-sm font-semibold text-ink">Change password</div>
                        <div className="text-xs text-ink-soft mt-0.5">We&apos;ll email you a secure reset link.</div>
                    </div>
                    <button
                        onClick={sendReset}
                        disabled={resetSent}
                        className="px-4 py-2 bg-surface border border-surface-border hover:bg-surface-muted text-ink font-medium rounded-lg text-sm inline-flex items-center gap-2 disabled:opacity-60"
                    >
                        <KeyRound className="w-4 h-4" />
                        {resetSent ? 'Email sent' : 'Send reset link'}
                    </button>
                </div>
                <div className="flex items-center justify-between py-2 border-t border-surface-border">
                    <div>
                        <div className="text-sm font-semibold text-ink">Sign out</div>
                        <div className="text-xs text-ink-soft mt-0.5">You&apos;ll be redirected to the sign-in page.</div>
                    </div>
                    <button
                        onClick={onSignOut}
                        className="px-4 py-2 bg-surface border border-surface-border hover:bg-red-50 hover:border-red-200 hover:text-red-600 text-ink-soft font-medium rounded-lg text-sm inline-flex items-center gap-2"
                    >
                        <LogOut className="w-4 h-4" /> Sign out
                    </button>
                </div>
            </Card>
        </div>
    );
}

// ─── Workspace ──────────────────────────────────────────────────────────────

function WorkspaceTab({ me, onUpdate }: { me: Me; onUpdate: (m: Me) => void }) {
    const [name, setName] = useState(me.workspace.name);
    const [language, setLanguage] = useState(me.workspace.language || 'en');
    const [timezone, setTimezone] = useState(me.workspace.timezone || 'Asia/Jakarta');
    const [saving, setSaving] = useState(false);

    const dirty =
        name.trim() !== me.workspace.name ||
        language !== (me.workspace.language || 'en') ||
        timezone !== (me.workspace.timezone || 'Asia/Jakarta');

    const save = async () => {
        setSaving(true);
        try {
            await api.patch('/tenants/current', {
                name: name.trim(),
                language,
                timezone,
            });
            onUpdate({ ...me, workspace: { ...me.workspace, name: name.trim(), language, timezone } });
            toast.success('Workspace updated');
        } catch {
            toast.error('Could not update workspace');
        } finally {
            setSaving(false);
        }
    };

    return (
        <Card title="Workspace" subtitle="Settings shared by everyone in this workspace.">
            <Field label="Workspace name">
                <input
                    value={name}
                    onChange={e => setName(e.target.value)}
                    className="w-full px-3.5 py-2.5 bg-surface border border-surface-border rounded-lg text-ink focus:ring-2 focus:ring-brand-200 focus:border-brand-400 focus:outline-none"
                />
            </Field>
            <Field label="Default AI language">
                <select
                    value={language}
                    onChange={e => setLanguage(e.target.value)}
                    className="w-full px-3.5 py-2.5 bg-surface border border-surface-border rounded-lg text-ink focus:ring-2 focus:ring-brand-200 focus:border-brand-400 focus:outline-none"
                >
                    {LANGUAGES.map(l => (
                        <option key={l.value} value={l.value}>{l.label}</option>
                    ))}
                </select>
                <p className="text-[11px] text-ink-soft mt-1">Language your AI agents default to when replying.</p>
            </Field>
            <Field label="Timezone">
                <select
                    value={timezone}
                    onChange={e => setTimezone(e.target.value)}
                    className="w-full px-3.5 py-2.5 bg-surface border border-surface-border rounded-lg text-ink focus:ring-2 focus:ring-brand-200 focus:border-brand-400 focus:outline-none"
                >
                    {TIMEZONES.map(tz => <option key={tz} value={tz}>{tz}</option>)}
                </select>
                <p className="text-[11px] text-ink-soft mt-1">Used for working-hours logic and daily summaries.</p>
            </Field>
            <div className="flex justify-end pt-2">
                <button
                    onClick={save}
                    disabled={saving || !dirty || !name.trim()}
                    className="px-4 py-2 bg-brand-500 hover:bg-brand-600 disabled:opacity-50 disabled:cursor-not-allowed text-white font-semibold rounded-lg text-sm inline-flex items-center gap-2"
                >
                    {saving ? <Loader2 className="w-4 h-4 animate-spin" /> : <Save className="w-4 h-4" />}
                    Save changes
                </button>
            </div>
        </Card>
    );
}

// ─── Data & Security ────────────────────────────────────────────────────────

function SecurityTab({ onDeleteWorkspace }: { onDeleteWorkspace: () => void }) {
    const [wiping, setWiping] = useState(false);
    const [deleting, setDeleting] = useState(false);

    const wipe = async () => {
        const ok = await confirmDialog({
            title: 'Delete all conversations?',
            message: 'Every conversation and message in this workspace will be permanently deleted. Your AI agents, documents, and WhatsApp linking stay.',
            confirmLabel: 'Delete all messages',
            danger: true,
        });
        if (!ok) return;
        setWiping(true);
        try {
            await api.post('/tenants/current/wipe');
            toast.success('All conversations deleted');
        } catch {
            toast.error('Could not wipe conversations');
        } finally {
            setWiping(false);
        }
    };

    const remove = async () => {
        // Two-step confirm because this is irreversible.
        const ok1 = await confirmDialog({
            title: 'Delete this workspace?',
            message: 'This permanently deletes your workspace, agents, conversations, documents, uploaded files, and your sign-in account. This cannot be undone.',
            confirmLabel: 'Continue',
            danger: true,
        });
        if (!ok1) return;
        const ok2 = await confirmDialog({
            title: 'Are you absolutely sure?',
            message: 'Type-of-no-return moment. You will be signed out. To use Relay again you would have to register from scratch.',
            confirmLabel: 'Yes, delete everything',
            danger: true,
        });
        if (!ok2) return;

        setDeleting(true);
        try {
            await api.delete('/tenants/current');
            toast.success('Workspace deleted');
            onDeleteWorkspace();
        } catch {
            toast.error('Could not delete workspace');
            setDeleting(false);
        }
    };

    return (
        <div className="space-y-6">
            <Card title="What Relay stores" subtitle="Full transparency on your data.">
                <div className="grid sm:grid-cols-2 gap-4 text-sm">
                    <div>
                        <div className="font-semibold text-ink mb-2">✅ We store</div>
                        <ul className="space-y-1.5 text-ink-soft">
                            <li>• WhatsApp messages sent to your business number after pairing</li>
                            <li>• Contact numbers + names of people who message you</li>
                            <li>• AI-generated replies and operator replies</li>
                            <li>• Documents you upload to train your agents</li>
                        </ul>
                    </div>
                    <div>
                        <div className="font-semibold text-ink mb-2">🚫 We don&apos;t store</div>
                        <ul className="space-y-1.5 text-ink-soft">
                            <li>• Your personal WhatsApp chats</li>
                            <li>• Contact profile photos</li>
                            <li>• Message history from before pairing</li>
                            <li>• Your WhatsApp password or credentials</li>
                        </ul>
                    </div>
                </div>
                <p className="text-xs text-ink-soft mt-4 pt-4 border-t border-surface-border">
                    Your data lives in an isolated database schema — no other Relay workspace can see it.
                </p>
            </Card>

            <Card title="Reset conversations" subtitle="Erase message history but keep your setup.">
                <div className="flex items-center justify-between">
                    <div className="text-sm text-ink-soft">
                        Deletes every conversation + message. Your agents, documents, and paired WhatsApp stay.
                    </div>
                    <button
                        onClick={wipe}
                        disabled={wiping}
                        className="ml-4 shrink-0 px-4 py-2 bg-red-50 hover:bg-red-100 border border-red-200 text-red-700 font-semibold rounded-lg text-sm inline-flex items-center gap-2 disabled:opacity-50"
                    >
                        {wiping ? <Loader2 className="w-4 h-4 animate-spin" /> : <PowerOff className="w-4 h-4" />}
                        Delete all messages
                    </button>
                </div>
            </Card>

            <div className="bg-red-50 border-2 border-red-200 rounded-2xl p-6">
                <div className="flex items-start gap-3 mb-4">
                    <ShieldAlert className="w-5 h-5 text-red-600 mt-0.5 shrink-0" />
                    <div>
                        <div className="font-bold text-red-900">Danger zone</div>
                        <p className="text-sm text-red-800 mt-0.5">
                            Permanently delete your workspace, all data, and your Relay account. This cannot be undone.
                        </p>
                    </div>
                </div>
                <div className="flex justify-end">
                    <button
                        onClick={remove}
                        disabled={deleting}
                        className="px-4 py-2 bg-red-600 hover:bg-red-700 disabled:opacity-50 text-white font-semibold rounded-lg text-sm inline-flex items-center gap-2"
                    >
                        {deleting ? <Loader2 className="w-4 h-4 animate-spin" /> : <Trash2 className="w-4 h-4" />}
                        Delete workspace permanently
                    </button>
                </div>
            </div>
        </div>
    );
}

// ─── Billing ────────────────────────────────────────────────────────────────

type Plan = {
    id: 'starter' | 'pro' | 'business';
    name: string;
    tagline: string;
    price_idr: number;
    max_wa_numbers: number;
    max_agents: number;
    max_conversations_monthly: number;
    max_team_seats: number;
    voice: boolean;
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

function BillingTab({ autoCheckout }: { autoCheckout?: string | null }) {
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
        checkout(autoCheckout);
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [loading, plans, sub, autoCheckout]);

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
                                <li className="flex items-start gap-2"><Check className={'w-3.5 h-3.5 mt-0.5 shrink-0 ' + (p.voice ? 'text-emerald-500' : 'text-ink-faint')} /> Voice cloning</li>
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

// ─── UI primitives ──────────────────────────────────────────────────────────

function Card({ title, subtitle, children }: { title: string; subtitle?: string; children: React.ReactNode }) {
    return (
        <div className="bg-surface border border-surface-border rounded-2xl shadow-sm p-6">
            <div className="mb-4">
                <h2 className="text-lg font-bold text-ink tracking-tight">{title}</h2>
                {subtitle && <p className="text-xs text-ink-soft mt-0.5">{subtitle}</p>}
            </div>
            <div className="space-y-4">{children}</div>
        </div>
    );
}

function Field({ label, children }: { label: string; children: React.ReactNode }) {
    return (
        <div>
            <label className="block text-sm font-medium text-ink-muted mb-1.5">{label}</label>
            {children}
        </div>
    );
}

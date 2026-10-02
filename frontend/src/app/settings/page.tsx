'use client';

import { Suspense, useEffect, useState } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import { sendPasswordResetEmail, signOut } from 'firebase/auth';
import { User, Building2, ShieldAlert, Trash2, PowerOff, KeyRound, LogOut, Save, Loader2 } from 'lucide-react';
import Sidebar from '@/components/Sidebar';
import LanguageSwitcher from '@/components/LanguageSwitcher';
import api from '@/lib/api';
import { auth } from '@/lib/firebase';
import { useT } from '@/lib/i18n/client';
import { translate } from '@/lib/i18n/translate';
import { checkoutDestination } from '@/lib/nextPath';
import { toast, confirmDialog } from '@/lib/toast';

type Tab = 'profile' | 'workspace' | 'security';

type Me = {
    agent: { id: string; name: string; email: string; role: string };
    workspace: { id: string; name: string; slug: string; language?: string; timezone?: string };
};

// The AI reply language stored on the workspace, not the UI language (that is
// the LanguageSwitcher on the Profile tab). Values go to the backend; labels
// live under workspace.aiLanguages. Add more when a real customer asks.
const LANGUAGES = ['en', 'id', 'auto'] as const;

// Small curated list — anything else can be typed later. Jakarta first because
// staging users are Indonesian. The IANA name is what the backend stores; the
// key picks a readable label so users never see "Asia/Kuala_Lumpur".
const TIMEZONES = [
    { value: 'Asia/Jakarta', key: 'jakarta' },
    { value: 'Asia/Makassar', key: 'makassar' },
    { value: 'Asia/Jayapura', key: 'jayapura' },
    { value: 'Asia/Singapore', key: 'singapore' },
    { value: 'Asia/Kuala_Lumpur', key: 'kualaLumpur' },
    { value: 'UTC', key: 'utc' },
] as const;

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
    const t = useT('settings');
    const router = useRouter();
    const searchParams = useSearchParams();
    const requestedTab = searchParams.get('tab');
    // Billing used to be a tab here, and old links and bookmarks still point at
    // ?tab=billing(&checkout=<plan>). Forward those to /billing, keeping the
    // plan so checkout still auto-starts.
    const legacyBilling = requestedTab === 'billing';
    const legacyCheckout = searchParams.get('checkout');
    const [tab, setTab] = useState<Tab>(
        requestedTab === 'workspace' || requestedTab === 'security'
            ? (requestedTab as Tab)
            : 'profile'
    );
    const [me, setMe] = useState<Me | null>(null);
    const [loading, setLoading] = useState(true);

    useEffect(() => {
        if (!legacyBilling) return;
        router.replace(legacyCheckout ? checkoutDestination(legacyCheckout) : '/billing');
    }, [legacyBilling, legacyCheckout, router]);

    useEffect(() => {
        // Skip the fetch when we're about to redirect away; the loading shell
        // stays up until /billing renders.
        if (legacyBilling) return;
        api.get('/auth/me')
            .then(res => setMe(res.data))
            // translate() reads the language at failure time; t in the deps
            // would refetch /auth/me on every language switch.
            .catch(() => toast.error(translate('settings.toast.loadFailed')))
            .finally(() => setLoading(false));
    }, [legacyBilling]);

    if (loading || !me) {
        return (
            <div className="flex min-h-screen bg-surface-muted">
                <Sidebar />
                <main className="flex-1 flex items-center justify-center text-ink-soft">
                    <Loader2 className="w-5 h-5 animate-spin mr-2" /> {t('loading')}
                </main>
            </div>
        );
    }

    const TABS: { id: Tab; icon: typeof User }[] = [
        { id: 'profile', icon: User },
        { id: 'workspace', icon: Building2 },
        { id: 'security', icon: ShieldAlert },
    ];

    return (
        <div className="flex min-h-screen bg-surface-muted">
            <Sidebar />
            <main className="flex-1 p-8 overflow-y-auto">
                <div className="max-w-3xl mx-auto">
                    <header className="mb-6">
                        <h1 className="text-3xl font-bold tracking-tight text-ink">{t('header.title')}</h1>
                        <p className="text-sm text-ink-soft mt-1 font-medium">{t('header.subtitle')}</p>
                    </header>

                    <div className="flex gap-1 bg-surface border border-surface-border rounded-xl p-1 mb-6 w-fit">
                        {TABS.map(item => (
                            <button
                                key={item.id}
                                onClick={() => setTab(item.id)}
                                className={
                                    'px-4 py-2 text-sm font-semibold rounded-lg transition-all inline-flex items-center gap-2 ' +
                                    (tab === item.id
                                        ? 'bg-brand-500 text-white shadow-sm'
                                        : 'text-ink-soft hover:text-ink hover:bg-surface-muted')
                                }
                            >
                                <item.icon className="w-4 h-4" />
                                {t(`tabs.${item.id}`)}
                            </button>
                        ))}
                    </div>

                    {tab === 'profile' && <ProfileTab me={me} onUpdate={setMe} onSignOut={() => handleSignOut(router)} />}
                    {tab === 'workspace' && <WorkspaceTab me={me} onUpdate={setMe} />}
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
    const t = useT('settings');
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
            toast.success(t('profile.toast.saved'));
        } catch {
            toast.error(t('profile.toast.saveFailed'));
        } finally {
            setSaving(false);
        }
    };

    const sendReset = async () => {
        try {
            await sendPasswordResetEmail(auth, me.agent.email);
            setResetSent(true);
            toast.success(t('profile.toast.resetSent'));
        } catch {
            toast.error(t('profile.toast.resetFailed'));
        }
    };

    return (
        <div className="space-y-6">
            <Card title={t('profile.title')} subtitle={t('profile.subtitle')}>
                <Field label={t('profile.nameLabel')}>
                    <input
                        value={name}
                        onChange={e => setName(e.target.value)}
                        className="w-full px-3.5 py-2.5 bg-surface border border-surface-border rounded-lg text-ink focus:ring-2 focus:ring-brand-200 focus:border-brand-400 focus:outline-none"
                    />
                </Field>
                <Field label={t('profile.emailLabel')}>
                    <input
                        value={me.agent.email}
                        disabled
                        className="w-full px-3.5 py-2.5 bg-surface-muted border border-surface-border rounded-lg text-ink-soft cursor-not-allowed"
                    />
                    <p className="text-[11px] text-ink-soft mt-1">{t('profile.emailHint')}</p>
                </Field>
                <div className="flex justify-end pt-2">
                    <button
                        onClick={saveName}
                        disabled={saving || name.trim() === me.agent.name || !name.trim()}
                        className="px-4 py-2 bg-brand-500 hover:bg-brand-600 disabled:opacity-50 disabled:cursor-not-allowed text-white font-semibold rounded-lg text-sm inline-flex items-center gap-2"
                    >
                        {saving ? <Loader2 className="w-4 h-4 animate-spin" /> : <Save className="w-4 h-4" />}
                        {t('actions.saveChanges')}
                    </button>
                </div>
            </Card>

            {/* A per-browser preference (the relay_lang cookie), so it lives with
                the personal settings and is never sent to the backend. */}
            <Card title={t('appLanguage.title')} subtitle={t('appLanguage.subtitle')}>
                <div>
                    <LanguageSwitcher variant="labelled" hideLabel />
                    <p className="text-[11px] text-ink-soft mt-1">{t('appLanguage.hint')}</p>
                </div>
            </Card>

            <Card title={t('account.title')} subtitle={t('account.subtitle')}>
                <div className="flex items-center justify-between py-2">
                    <div>
                        <div className="text-sm font-semibold text-ink">{t('account.passwordTitle')}</div>
                        <div className="text-xs text-ink-soft mt-0.5">{t('account.passwordHint')}</div>
                    </div>
                    <button
                        onClick={sendReset}
                        disabled={resetSent}
                        className="px-4 py-2 bg-surface border border-surface-border hover:bg-surface-muted text-ink font-medium rounded-lg text-sm inline-flex items-center gap-2 disabled:opacity-60"
                    >
                        <KeyRound className="w-4 h-4" />
                        {resetSent ? t('account.resetSent') : t('account.sendReset')}
                    </button>
                </div>
                <div className="flex items-center justify-between py-2 border-t border-surface-border">
                    <div>
                        <div className="text-sm font-semibold text-ink">{t('account.signOutTitle')}</div>
                        <div className="text-xs text-ink-soft mt-0.5">{t('account.signOutHint')}</div>
                    </div>
                    <button
                        onClick={onSignOut}
                        className="px-4 py-2 bg-surface border border-surface-border hover:bg-red-50 hover:border-red-200 hover:text-red-600 text-ink-soft font-medium rounded-lg text-sm inline-flex items-center gap-2"
                    >
                        <LogOut className="w-4 h-4" /> {t('account.signOut')}
                    </button>
                </div>
            </Card>
        </div>
    );
}

// ─── Workspace ──────────────────────────────────────────────────────────────

function WorkspaceTab({ me, onUpdate }: { me: Me; onUpdate: (m: Me) => void }) {
    const t = useT('settings');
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
            toast.success(t('workspace.toast.saved'));
        } catch {
            toast.error(t('workspace.toast.saveFailed'));
        } finally {
            setSaving(false);
        }
    };

    return (
        <Card title={t('workspace.title')} subtitle={t('workspace.subtitle')}>
            <Field label={t('workspace.nameLabel')}>
                <input
                    value={name}
                    onChange={e => setName(e.target.value)}
                    className="w-full px-3.5 py-2.5 bg-surface border border-surface-border rounded-lg text-ink focus:ring-2 focus:ring-brand-200 focus:border-brand-400 focus:outline-none"
                />
            </Field>
            <Field label={t('workspace.aiLanguageLabel')}>
                <select
                    value={language}
                    onChange={e => setLanguage(e.target.value)}
                    className="w-full px-3.5 py-2.5 bg-surface border border-surface-border rounded-lg text-ink focus:ring-2 focus:ring-brand-200 focus:border-brand-400 focus:outline-none"
                >
                    {LANGUAGES.map(value => (
                        <option key={value} value={value}>{t(`workspace.aiLanguages.${value}`)}</option>
                    ))}
                </select>
                <p className="text-[11px] text-ink-soft mt-1">{t('workspace.aiLanguageHint')}</p>
            </Field>
            <Field label={t('workspace.timezoneLabel')}>
                <select
                    value={timezone}
                    onChange={e => setTimezone(e.target.value)}
                    className="w-full px-3.5 py-2.5 bg-surface border border-surface-border rounded-lg text-ink focus:ring-2 focus:ring-brand-200 focus:border-brand-400 focus:outline-none"
                >
                    {TIMEZONES.map(tz => <option key={tz.value} value={tz.value}>{t(`workspace.timezones.${tz.key}`)}</option>)}
                </select>
                <p className="text-[11px] text-ink-soft mt-1">{t('workspace.timezoneHint')}</p>
            </Field>
            <div className="flex justify-end pt-2">
                <button
                    onClick={save}
                    disabled={saving || !dirty || !name.trim()}
                    className="px-4 py-2 bg-brand-500 hover:bg-brand-600 disabled:opacity-50 disabled:cursor-not-allowed text-white font-semibold rounded-lg text-sm inline-flex items-center gap-2"
                >
                    {saving ? <Loader2 className="w-4 h-4 animate-spin" /> : <Save className="w-4 h-4" />}
                    {t('actions.saveChanges')}
                </button>
            </div>
        </Card>
    );
}

// ─── Data & Security ────────────────────────────────────────────────────────

function SecurityTab({ onDeleteWorkspace }: { onDeleteWorkspace: () => void }) {
    const t = useT('settings');
    const tc = useT('common');
    const [wiping, setWiping] = useState(false);
    const [deleting, setDeleting] = useState(false);

    const wipe = async () => {
        const ok = await confirmDialog({
            title: t('reset.confirmTitle'),
            message: t('reset.confirmMessage'),
            confirmLabel: t('reset.deleteAll'),
            danger: true,
        });
        if (!ok) return;
        setWiping(true);
        try {
            await api.post('/tenants/current/wipe');
            toast.success(t('reset.toast.done'));
        } catch {
            toast.error(t('reset.toast.failed'));
        } finally {
            setWiping(false);
        }
    };

    const remove = async () => {
        // Two-step confirm because this is irreversible.
        const ok1 = await confirmDialog({
            title: t('danger.confirmTitle'),
            message: t('danger.confirmMessage'),
            confirmLabel: tc('actions.continue'),
            danger: true,
        });
        if (!ok1) return;
        const ok2 = await confirmDialog({
            title: t('danger.finalTitle'),
            message: t('danger.finalMessage'),
            confirmLabel: t('danger.finalConfirm'),
            danger: true,
        });
        if (!ok2) return;

        setDeleting(true);
        try {
            await api.delete('/tenants/current');
            toast.success(t('danger.toast.done'));
            onDeleteWorkspace();
        } catch {
            toast.error(t('danger.toast.failed'));
            setDeleting(false);
        }
    };

    return (
        <div className="space-y-6">
            <Card title={t('data.title')} subtitle={t('data.subtitle')}>
                <div className="grid sm:grid-cols-2 gap-4 text-sm">
                    <div>
                        <div className="font-semibold text-ink mb-2">{t('data.weStore')}</div>
                        <ul className="space-y-1.5 text-ink-soft">
                            <li>• {t('data.stored.messages')}</li>
                            <li>• {t('data.stored.contacts')}</li>
                            <li>• {t('data.stored.replies')}</li>
                            <li>• {t('data.stored.documents')}</li>
                        </ul>
                    </div>
                    <div>
                        <div className="font-semibold text-ink mb-2">{t('data.weDontStore')}</div>
                        <ul className="space-y-1.5 text-ink-soft">
                            <li>• {t('data.notStored.personalChats')}</li>
                            <li>• {t('data.notStored.profilePhotos')}</li>
                            <li>• {t('data.notStored.oldHistory')}</li>
                            <li>• {t('data.notStored.credentials')}</li>
                        </ul>
                    </div>
                </div>
                <p className="text-xs text-ink-soft mt-4 pt-4 border-t border-surface-border">
                    {t('data.isolation')}
                </p>
            </Card>

            <Card title={t('reset.title')} subtitle={t('reset.subtitle')}>
                <div className="flex items-center justify-between">
                    <div className="text-sm text-ink-soft">
                        {t('reset.description')}
                    </div>
                    <button
                        onClick={wipe}
                        disabled={wiping}
                        className="ml-4 shrink-0 px-4 py-2 bg-red-50 hover:bg-red-100 border border-red-200 text-red-700 font-semibold rounded-lg text-sm inline-flex items-center gap-2 disabled:opacity-50"
                    >
                        {wiping ? <Loader2 className="w-4 h-4 animate-spin" /> : <PowerOff className="w-4 h-4" />}
                        {t('reset.deleteAll')}
                    </button>
                </div>
            </Card>

            <div className="bg-red-50 border-2 border-red-200 rounded-2xl p-6">
                <div className="flex items-start gap-3 mb-4">
                    <ShieldAlert className="w-5 h-5 text-red-600 mt-0.5 shrink-0" />
                    <div>
                        <div className="font-bold text-red-900">{t('danger.title')}</div>
                        <p className="text-sm text-red-800 mt-0.5">
                            {t('danger.description')}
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
                        {t('danger.deleteWorkspace')}
                    </button>
                </div>
            </div>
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

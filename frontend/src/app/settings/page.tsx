'use client';

import { Suspense, useEffect, useState, type ReactNode } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import { sendPasswordResetEmail, signOut } from 'firebase/auth';
import Sidebar from '@/components/Sidebar';
import LanguageSwitcher from '@/components/LanguageSwitcher';
import {
    Button,
    Card,
    CardBody,
    CardFooter,
    CardHeader,
    Field,
    Input,
    Notice,
    PageHeader,
    Select,
    Spinner,
    Tab,
    TabList,
    TabPanel,
    Tabs,
} from '@/components/ui';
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
    const tc = useT('common');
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

    let content: ReactNode;
    if (loading || legacyBilling) {
        content = (
            <div className="flex justify-center py-12">
                <Spinner size="md" label={t('loading')} />
            </div>
        );
    } else if (!me) {
        // The fetch failed (the toast already said so). Keep the reason on the
        // page instead of an endless spinner; a reload runs the same fetch.
        content = (
            <Notice
                tone="danger"
                role="alert"
                action={<Button size="sm" onClick={() => window.location.reload()}>{tc('actions.retry')}</Button>}
            >
                {t('toast.loadFailed')}
            </Notice>
        );
    } else {
        content = (
            <Tabs value={tab} onValueChange={setTab}>
                <TabList aria-label={t('tabs.label')}>
                    <Tab value="profile">{t('tabs.profile')}</Tab>
                    <Tab value="workspace">{t('tabs.workspace')}</Tab>
                    <Tab value="security">{t('tabs.security')}</Tab>
                </TabList>
                <TabPanel value="profile">
                    <ProfileTab me={me} onUpdate={setMe} onSignOut={() => handleSignOut(router)} />
                </TabPanel>
                <TabPanel value="workspace">
                    <WorkspaceTab me={me} onUpdate={setMe} />
                </TabPanel>
                <TabPanel value="security">
                    <SecurityTab onDeleteWorkspace={() => handleSignOut(router)} />
                </TabPanel>
            </Tabs>
        );
    }

    return (
        <div className="flex h-screen bg-surface-muted">
            <Sidebar />
            <main className="min-w-0 flex-1 overflow-y-auto">
                <div className="mx-auto max-w-3xl px-4 py-6 sm:px-6">
                    <PageHeader title={t('header.title')} description={t('header.subtitle')} />
                    {content}
                </div>
            </main>
        </div>
    );
}

async function handleSignOut(router: ReturnType<typeof useRouter>) {
    try { await signOut(auth); } catch { /* ignore */ }
    router.push('/login');
}

// One line in a card: what it is on the left, its action on the right
// (stacked on phones).
function SettingRow({ title, description, action }: { title: string; description: string; action: ReactNode }) {
    return (
        <li className="flex flex-col gap-3 px-5 py-4 sm:flex-row sm:items-center sm:justify-between sm:gap-6">
            <div className="min-w-0">
                <p className="text-sm font-medium text-ink">{title}</p>
                <p className="mt-0.5 text-sm text-ink-soft">{description}</p>
            </div>
            <div className="shrink-0">{action}</div>
        </li>
    );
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

    const empty = !name.trim();
    const unchanged = name.trim() === me.agent.name;

    return (
        <div className="space-y-6">
            <Card>
                <CardHeader title={t('profile.title')} description={t('profile.subtitle')} />
                <CardBody className="space-y-4">
                    <Field label={t('profile.nameLabel')}>
                        <Input
                            value={name}
                            onChange={e => setName(e.target.value)}
                            autoComplete="name"
                            placeholder={t('profile.namePlaceholder')}
                        />
                    </Field>
                    <Field label={t('profile.emailLabel')} hint={t('profile.emailHint')} disabled>
                        <Input type="email" value={me.agent.email} readOnly />
                    </Field>
                </CardBody>
                <CardFooter>
                    {/* Why Save is disabled, next to it. */}
                    {!saving && (empty || unchanged) && (
                        <p className="text-sm text-ink-soft sm:mr-auto">
                            {empty ? t('profile.nameRequired') : t('actions.noChanges')}
                        </p>
                    )}
                    <Button
                        variant="primary"
                        loading={saving}
                        disabled={!saving && (empty || unchanged)}
                        onClick={saveName}
                    >
                        {saving ? t('actions.saving') : t('actions.saveChanges')}
                    </Button>
                </CardFooter>
            </Card>

            {/* A per-browser preference (the relay_lang cookie), so it lives with
                the personal settings and is never sent to the backend. */}
            <Card>
                <CardHeader title={t('appLanguage.title')} description={t('appLanguage.subtitle')} />
                <CardBody className="space-y-2">
                    <LanguageSwitcher variant="labelled" hideLabel />
                    <p className="text-sm text-ink-soft">{t('appLanguage.hint')}</p>
                </CardBody>
            </Card>

            <Card className="overflow-hidden">
                <CardHeader title={t('account.title')} description={t('account.subtitle')} />
                <ul className="mt-5 divide-y border-t">
                    <SettingRow
                        title={t('account.passwordTitle')}
                        description={t('account.passwordHint')}
                        action={
                            <Button onClick={sendReset} disabled={resetSent}>
                                {resetSent ? t('account.resetSent') : t('account.sendReset')}
                            </Button>
                        }
                    />
                    <SettingRow
                        title={t('account.signOutTitle')}
                        description={t('account.signOutHint')}
                        action={<Button onClick={onSignOut}>{t('account.signOut')}</Button>}
                    />
                </ul>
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
    const empty = !name.trim();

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
        <Card>
            <CardHeader title={t('workspace.title')} description={t('workspace.subtitle')} />
            <CardBody className="space-y-4">
                <Field label={t('workspace.nameLabel')}>
                    <Input
                        value={name}
                        onChange={e => setName(e.target.value)}
                        autoComplete="organization"
                        placeholder={t('workspace.namePlaceholder')}
                    />
                </Field>
                <div className="grid gap-4 sm:grid-cols-2">
                    <Field label={t('workspace.aiLanguageLabel')} hint={t('workspace.aiLanguageHint')}>
                        <Select value={language} onChange={e => setLanguage(e.target.value)}>
                            {LANGUAGES.map(value => (
                                <option key={value} value={value}>{t(`workspace.aiLanguages.${value}`)}</option>
                            ))}
                        </Select>
                    </Field>
                    <Field label={t('workspace.timezoneLabel')} hint={t('workspace.timezoneHint')}>
                        <Select value={timezone} onChange={e => setTimezone(e.target.value)}>
                            {TIMEZONES.map(tz => (
                                <option key={tz.value} value={tz.value}>{t(`workspace.timezones.${tz.key}`)}</option>
                            ))}
                        </Select>
                    </Field>
                </div>
            </CardBody>
            <CardFooter>
                {!saving && (empty || !dirty) && (
                    <p className="text-sm text-ink-soft sm:mr-auto">
                        {empty ? t('workspace.nameRequired') : t('actions.noChanges')}
                    </p>
                )}
                <Button variant="primary" loading={saving} disabled={!saving && (!dirty || empty)} onClick={save}>
                    {saving ? t('actions.saving') : t('actions.saveChanges')}
                </Button>
            </CardFooter>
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
            <Card>
                <CardHeader title={t('data.title')} description={t('data.subtitle')} />
                <CardBody className="space-y-5">
                    <div className="grid gap-5 sm:grid-cols-2 sm:gap-6">
                        <div>
                            <h3 className="text-sm font-semibold text-ink">{t('data.weStore')}</h3>
                            <ul className="mt-2 list-disc space-y-1.5 pl-5 text-sm text-ink-muted">
                                <li>{t('data.stored.messages')}</li>
                                <li>{t('data.stored.contacts')}</li>
                                <li>{t('data.stored.replies')}</li>
                                <li>{t('data.stored.documents')}</li>
                            </ul>
                        </div>
                        <div>
                            <h3 className="text-sm font-semibold text-ink">{t('data.weDontStore')}</h3>
                            <ul className="mt-2 list-disc space-y-1.5 pl-5 text-sm text-ink-muted">
                                <li>{t('data.notStored.otherNumbers')}</li>
                                <li>{t('data.notStored.groups')}</li>
                                <li>{t('data.notStored.credentials')}</li>
                            </ul>
                        </div>
                    </div>
                    <Notice tone="neutral">{t('data.isolation')}</Notice>
                </CardBody>
            </Card>

            <Card className="overflow-hidden">
                <CardHeader title={t('danger.title')} />
                <CardBody>
                    <Notice tone="danger">{t('danger.notice')}</Notice>
                </CardBody>
                <ul className="divide-y border-t">
                    <SettingRow
                        title={t('reset.title')}
                        description={t('reset.description')}
                        action={
                            <Button loading={wiping} onClick={wipe}>
                                {wiping ? t('reset.deleting') : t('reset.deleteAll')}
                            </Button>
                        }
                    />
                    <SettingRow
                        title={t('danger.workspaceTitle')}
                        description={t('danger.description')}
                        action={
                            <Button loading={deleting} onClick={remove}>
                                {deleting ? t('danger.deleting') : t('danger.deleteWorkspace')}
                            </Button>
                        }
                    />
                </ul>
            </Card>
        </div>
    );
}

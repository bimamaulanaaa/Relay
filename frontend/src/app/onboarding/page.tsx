'use client';

import { useEffect, useRef, useState, type ReactNode } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { ArrowLeft, ArrowRight, Paperclip, QrCode } from 'lucide-react';
import api from '@/lib/api';
import ThemeToggle from '@/components/ThemeToggle';
import LanguageSwitcher from '@/components/LanguageSwitcher';
import { Logo } from '@/components/Logo';
import {
    Button,
    Card,
    CardBody,
    CardButton,
    CardFooter,
    ChatBubble,
    ChatComposer,
    ChatTyping,
    ComposerAttachment,
    Field,
    FileButton,
    Input,
    Notice,
    ProgressBar,
    SegmentedControl,
    Spinner,
    Textarea,
    focusRing,
} from '@/components/ui';
import { toast, confirmDialog } from '@/lib/toast';
import {
    AGENT_TEMPLATES, getTemplate, defaultAgentName, choiceLabel,
    type AgentTemplate,
} from '@/lib/agentTemplates';
import { FormattedText } from '@/lib/formatMessage';
import { INTEGRATIONS_ENABLED } from '@/lib/features';
import { cn } from '@/lib/utils';
import { useT } from '@/lib/i18n/client';
import type { TKey } from '@/lib/i18n/types';

type Step = 'welcome' | 'template' | 'questions' | 'connect' | 'test' | 'done';

const STEP_ORDER: Step[] = ['welcome', 'template', 'questions', 'connect', 'test', 'done'];

// What the progress bar names. Picking a method, a template and answering the
// template's questions are all one stage ("Buat agen AI"), so the count never
// jumps when the chat builder skips the questions. Welcome isn't counted: it
// lists these stages itself.
type Stage = 'build' | 'connect' | 'test' | 'live';
const STAGES: { id: Stage; name: TKey<'onboarding'>; text: TKey<'onboarding'> }[] = [
    { id: 'build', name: 'progress.stages.build', text: 'welcome.steps.build' },
    { id: 'connect', name: 'progress.stages.connect', text: 'welcome.steps.connect' },
    { id: 'test', name: 'progress.stages.test', text: 'welcome.steps.test' },
    { id: 'live', name: 'progress.stages.live', text: 'welcome.steps.live' },
];
const STAGE_OF: Record<Step, Stage | null> = {
    welcome: null,
    template: 'build',
    questions: 'build',
    connect: 'connect',
    test: 'test',
    done: 'live',
};

function normalizePhone(s: string): string {
    return s.replace(/\D/g, '');
}

// Onboarding progress is persisted so navigating steps or refreshing the page
// doesn't wipe the operator's answers / connection state.
const STORAGE_KEY = 'relay_onboarding_v1';

function loadPersisted(): Record<string, any> {
    if (typeof window === 'undefined') return {};
    try {
        return JSON.parse(localStorage.getItem(STORAGE_KEY) || '{}');
    } catch {
        return {};
    }
}

function clearPersisted() {
    try { localStorage.removeItem(STORAGE_KEY); } catch { /* ignore */ }
}

// `value` is persisted and written into the agent's instructions (see
// applyLanguage), so it stays English; only the button label is translated.
const LANGUAGES = [
    { value: 'Bahasa Indonesia', labelKey: 'method.languages.indonesian' },
    { value: 'English', labelKey: 'method.languages.english' },
    { value: 'Auto (match the customer)', labelKey: 'method.languages.auto' },
] as const;

// SegmentedControl wraps (flex-wrap) when its options don't fit, which on a
// 390px phone leaves one option alone on a second row. Below `sm` these lay the
// options out as an even grid instead; from `sm` up the control is unchanged.
// Layout only (display, width, columns), as DESIGN.md allows for className.
const SEGMENTED_STACK = 'grid w-full grid-cols-1 sm:inline-flex sm:w-auto';
const SEGMENTED_GRID = 'grid w-full grid-cols-2 sm:inline-flex sm:w-auto';

// questions.title needs the role as a noun that reads mid-sentence ("your
// customer support"), which template names such as "Custom" don't give. The rest
// of the template copy comes from lib/agentTemplates.ts, already translated.
const ROLE_KEYS: Record<string, TKey<'onboarding'>> = {
    support: 'questions.roles.support',
    sales: 'questions.roles.sales',
    receptionist: 'questions.roles.receptionist',
    custom: 'questions.roles.custom',
};

// Bake the operator's chosen reply language into the agent's system prompt so
// the AI answers in it regardless of what language the customer writes in.
function applyLanguage(prompt: string, language: string): string {
    const instr = language.startsWith('Auto')
        ? 'Always reply in the same language the customer writes in.'
        : `Always reply to customers in ${language}, regardless of the language they write in.`;
    return `${prompt}\n\n${instr}`;
}

export default function OnboardingPage() {
    const router = useRouter();
    const t = useT('onboarding');

    // The wizard restores its saved progress from localStorage, which the
    // server can't read. Mounting it only after hydration keeps the server HTML
    // and the first client render identical. (A mismatch made React re-create
    // the document and drop the `dark` class, so a returning user saw this page
    // in light mode.)
    const [mounted, setMounted] = useState(false);
    useEffect(() => setMounted(true), []);

    const handleSkip = () => { clearPersisted(); router.push('/inbox'); };

    return (
        <div className="flex min-h-screen flex-col bg-surface-muted">
            <header className="flex h-14 shrink-0 items-center justify-between gap-3 border-b bg-surface px-4 sm:px-6">
                <Logo variant="lockup" size={28} />
                <div className="flex items-center gap-1 sm:gap-2">
                    {/* The full label doesn't fit next to the logo and two buttons on a phone. */}
                    <Button variant="ghost" size="sm" onClick={handleSkip}>
                        <span className="sm:hidden">{t('header.skipShort')}</span>
                        <span className="hidden sm:inline">{t('header.skip')}</span>
                    </Button>
                    <LanguageSwitcher />
                    <ThemeToggle />
                </div>
            </header>

            <main className="mx-auto w-full max-w-2xl flex-1 space-y-6 px-4 py-6 sm:px-6">
                {mounted && <Wizard />}
            </main>
        </div>
    );
}

function Wizard() {
    const router = useRouter();
    const t = useT('onboarding');
    const [persisted] = useState(loadPersisted);
    const [step, setStep] = useState<Step>(persisted.step || 'welcome');

    // How the operator wants to define the agent at the 'template' step:
    // null = method chooser, 'template' = ready-made roles, 'chat' = AI builder.
    const [method, setMethod] = useState<'template' | 'chat' | null>(persisted.method ?? null);

    // Template state
    const [templateId, setTemplateId] = useState<string | null>(persisted.templateId ?? null);
    const [answers, setAnswers] = useState<Record<string, string>>(persisted.answers ?? {});
    const [language, setLanguage] = useState<string>(persisted.language ?? LANGUAGES[0].value);
    const [savingAgent, setSavingAgent] = useState(false);
    const [agentId, setAgentId] = useState<string | null>(persisted.agentId ?? null);

    // WhatsApp connection state
    const [qrLink, setQrLink] = useState<string | null>(null);
    const [deviceId, setDeviceId] = useState<string | null>(persisted.deviceId ?? null);
    const [channelId, setChannelId] = useState<string | null>(persisted.channelId ?? null);
    const [waConnected, setWaConnected] = useState(false);
    const [waPhone, setWaPhone] = useState<string>(persisted.waPhone ?? '');
    // Human fallback is mandatory — escalations need a person to hand off to.
    const [fallbackNumber, setFallbackNumber] = useState<string>(persisted.fallbackNumber ?? '');
    const statusPollRef = useRef<ReturnType<typeof setInterval> | null>(null);

    // Test step state
    const [testNumber, setTestNumber] = useState(persisted.testNumber ?? '');
    const [testDetected, setTestDetected] = useState(false);
    const [testMessage, setTestMessage] = useState<string>('');
    const testPollRef = useRef<ReturnType<typeof setInterval> | null>(null);
    // Baseline last_message_at for the test number's conversation at the moment
    // testing starts — so a chat synced from WhatsApp history doesn't count as a
    // successful test. We only declare success when a NEW message arrives.
    const testBaselineRef = useRef<string>('');

    const template = getTemplate(templateId);

    // Persist progress on every meaningful change.
    useEffect(() => {
        try {
            localStorage.setItem(STORAGE_KEY, JSON.stringify({
                step, method, templateId, answers, language, agentId, deviceId, channelId, waPhone, testNumber, fallbackNumber,
            }));
        } catch { /* ignore quota / disabled storage */ }
    }, [step, method, templateId, answers, language, agentId, deviceId, channelId, waPhone, testNumber, fallbackNumber]);

    // The 'questions' step only applies to the template method. When the operator
    // built with AI (no template), skip it in both directions so they never land
    // on a blank step or get stuck.
    const skipQuestions = (idx: number, dir: 1 | -1): number => {
        if (STEP_ORDER[idx] === 'questions' && !template) return idx + dir;
        return idx;
    };
    const goNext = () => {
        const idx = STEP_ORDER.indexOf(step);
        if (idx < STEP_ORDER.length - 1) {
            const target = skipQuestions(idx + 1, 1);
            setStep(STEP_ORDER[Math.min(target, STEP_ORDER.length - 1)]);
        }
    };
    const goBack = () => {
        const idx = STEP_ORDER.indexOf(step);
        if (idx > 0) {
            const target = skipQuestions(idx - 1, -1);
            setStep(STEP_ORDER[Math.max(target, 0)]);
        }
    };

    // ───── Step 3 → create agent and advance ─────
    const handleCreateAgent = async () => {
        if (!template) return;
        setSavingAgent(true);
        try {
            const name = defaultAgentName(template, answers);
            const systemPrompt = applyLanguage(template.systemPrompt(answers), language);
            const res = await api.post('/agents/', {
                name,
                description: template.description,
                system_prompt: systemPrompt,
                knowledge_base: '',
                status: true,
            });
            setAgentId(res.data.id);
            toast.success(t('toast.agentCreated'));
            setStep('connect');
        } catch (err) {
            toast.error(t('errors.createAgent'));
        } finally {
            setSavingAgent(false);
        }
    };

    // ───── Chat builder → create agent from the wizard draft and advance ─────
    // Attachments collected in the chat are uploaded after the agent exists
    // (uploading needs an agent id). The AI never read their contents.
    const handleCreateAgentFromDraft = async (
        draft: {
            name?: string;
            description?: string;
            system_prompt?: string;
            knowledge_base?: string;
        },
        attachments: WizardAttachment[] = [],
    ) => {
        setSavingAgent(true);
        try {
            const res = await api.post('/agents/', {
                name: draft.name || t('builder.defaultAgentName'),
                description: draft.description || '',
                system_prompt: applyLanguage(draft.system_prompt || '', language),
                knowledge_base: draft.knowledge_base || '',
                status: true,
            });
            const newId = res.data.id;
            setAgentId(newId);
            for (const att of attachments) {
                try {
                    const fd = new FormData();
                    fd.append('file', att.file);
                    if (att.kind === 'image') {
                        fd.append('caption', att.caption.trim() || att.file.name);
                        await api.post(`/agents/${newId}/images`, fd, {
                            headers: { 'Content-Type': 'multipart/form-data' },
                        });
                    } else {
                        fd.append('title', att.caption.trim() || att.file.name);
                        fd.append('description', '');
                        fd.append('purpose', '');
                        await api.post(`/agents/${newId}/documents`, fd, {
                            headers: { 'Content-Type': 'multipart/form-data' },
                        });
                    }
                } catch (e) {
                    console.error('Failed to upload attachment', att.file.name, e);
                    toast.error(t('toast.uploadFailed', { name: att.file.name }));
                }
            }
            toast.success(t('toast.agentCreated'));
            setStep('connect');
        } catch (err) {
            toast.error(t('errors.createAgent'));
        } finally {
            setSavingAgent(false);
        }
    };

    // ───── Step 4 → request a QR and poll connection ─────
    const startWaConnect = async () => {
        try {
            const res = await api.get('/channels/whatsapp/qr?channel_name=' + encodeURIComponent(t('connect.defaultChannelName')));
            setQrLink(res.data.qr);
            setDeviceId(res.data.device_id);
        } catch (err: any) {
            if (err?.__handled || err?.response?.status === 402) return; // plan-gate toast already shown
            toast.error(t('errors.qr'));
        }
    };

    useEffect(() => {
        if (step !== 'connect' || !deviceId || waConnected) return;
        statusPollRef.current = setInterval(async () => {
            try {
                const res = await api.get(`/channels/whatsapp/status?device_id=${deviceId}`);
                if (res.data.connected) {
                    setWaConnected(true);
                    // GoWA sometimes returns the internal device label ("tenant-…")
                    // as the phone. Never surface that raw string to the operator.
                    const p: string = res.data.phone || '';
                    setWaPhone(p.startsWith('tenant-') ? '' : p);
                }
            } catch { /* keep polling */ }
        }, 3000);
        return () => {
            if (statusPollRef.current) clearInterval(statusPollRef.current);
        };
    }, [step, deviceId, waConnected]);

    // After WA connects we need the channel id to wire the agent + config.
    // testPhone !== null → test mode (only replies to that number).
    // testPhone === null → go live (replies to everyone).
    const linkAgentToChannel = async (testPhone: string | null): Promise<string | null> => {
        try {
            const tenants = await api.get('/tenants/');
            const channels: any[] = tenants.data || [];
            const channel = channels.find(c => c.device_id === deviceId);
            if (!channel) {
                toast.error(t('errors.channelNotFound'));
                return null;
            }
            setChannelId(channel.id);

            const fb = normalizePhone(fallbackNumber);
            const config: Record<string, any> = testPhone !== null
                ? { test_mode: true, allowed_numbers: [testPhone] }
                : { test_mode: false };
            if (fb) config.fallback_number = fb;
            await Promise.all([
                agentId ? api.put(`/tenants/channels/${channel.id}/agent`, { ai_agent_id: agentId }) : Promise.resolve(),
                api.put(`/tenants/channels/${channel.id}/config`, config),
            ]);
            return channel.id;
        } catch (err) {
            toast.error(t('errors.saveChannel'));
            return null;
        }
    };

    // ───── Step 5 → poll for any incoming message from the test number ─────
    useEffect(() => {
        if (step !== 'test' || !channelId || testDetected) return;
        const expected = normalizePhone(testNumber);
        if (!expected) return;

        testPollRef.current = setInterval(async () => {
            try {
                const res = await api.get('/conversations', { params: { channel_id: channelId } });
                const convs: any[] = res.data || [];
                const match = convs.find(c => normalizePhone(c.contact_phone || c.external_id || '') === expected);
                // Only count it as a successful test when a NEW message has arrived
                // since we started — not a chat that was synced from WA history.
                if (match && (match.last_message_at || '') !== testBaselineRef.current) {
                    setTestDetected(true);
                    setTestMessage(match.last_message || '');
                }
            } catch { /* keep polling */ }
        }, 3000);
        return () => {
            if (testPollRef.current) clearInterval(testPollRef.current);
        };
    }, [step, channelId, testDetected, testNumber]);

    const handleStartTest = async () => {
        if (normalizePhone(fallbackNumber).length < 8) {
            toast.error(t('errors.fallbackRequired'));
            return;
        }
        const cleaned = normalizePhone(testNumber);
        if (!cleaned || cleaned.length < 8) {
            toast.error(t('errors.invalidTestNumber'));
            return;
        }
        const cid = await linkAgentToChannel(cleaned);
        if (!cid) return;
        setTestNumber(cleaned);
        // Snapshot the number's current conversation timestamp (if any) so a
        // previously-synced chat doesn't immediately read as a passing test.
        try {
            const res = await api.get('/conversations', { params: { channel_id: cid } });
            const convs: any[] = res.data || [];
            const existing = convs.find(c => normalizePhone(c.contact_phone || c.external_id || '') === cleaned);
            testBaselineRef.current = existing?.last_message_at || '';
        } catch {
            testBaselineRef.current = '';
        }
        setTestDetected(false);
        setStep('test');
    };

    // Item 12: skip the test entirely and go straight to live. Going live can be
    // undone from Channels, so neither go-live confirm uses the danger style.
    const handleGoLiveDirect = async () => {
        if (normalizePhone(fallbackNumber).length < 8) {
            toast.error(t('errors.fallbackRequired'));
            return;
        }
        const ok = await confirmDialog({
            title: t('confirm.goLiveNowTitle'),
            message: t('confirm.goLiveNowMessage'),
            confirmLabel: t('confirm.goLive'),
        });
        if (!ok) return;
        const cid = await linkAgentToChannel(null);
        if (!cid) return;
        toast.success(t('toast.live'));
        clearPersisted();
        router.push('/inbox');
    };

    const handleGoLive = async () => {
        const ok = await confirmDialog({
            title: t('confirm.goLiveTitle'),
            message: t('confirm.goLiveMessage'),
            confirmLabel: t('confirm.goLive'),
        });
        if (!ok) return;
        if (channelId) {
            try {
                await api.put(`/tenants/channels/${channelId}/config`, { test_mode: false });
                toast.success(t('toast.live'));
            } catch {
                toast.error(t('errors.goLive'));
                return;
            }
        }
        clearPersisted();
        router.push('/inbox');
    };

    const handleStayInTest = () => {
        toast.info(t('toast.stayingInTest'));
        clearPersisted();
        router.push('/inbox');
    };

    const stage = STAGE_OF[step];
    const stageIndex = stage ? STAGES.findIndex(s => s.id === stage) : -1;

    return (
        <>
            {stageIndex >= 0 && (
                <ProgressBar
                    label={t('progress.step', {
                        current: stageIndex + 1,
                        total: STAGES.length,
                        name: t(STAGES[stageIndex].name),
                    })}
                    valueText={t('progress.stepShort', { current: stageIndex + 1, total: STAGES.length })}
                    hideValueText
                    value={stageIndex + 1}
                    max={STAGES.length}
                />
            )}

            {step === 'welcome' && <Welcome onNext={goNext} />}

            {step === 'template' && method === null && (
                <MethodChooser
                    onPick={setMethod}
                    onBack={goBack}
                    language={language}
                    setLanguage={setLanguage}
                />
            )}

            {step === 'template' && method === 'template' && (
                <TemplatePicker
                    selectedId={templateId}
                    onSelect={id => setTemplateId(id)}
                    onBack={() => setMethod(null)}
                    onNext={() => {
                        if (!templateId) {
                            toast.info(t('toast.pickTemplate'));
                            return;
                        }
                        goNext();
                    }}
                />
            )}

            {step === 'template' && method === 'chat' && (
                <WizardBuilder
                    onBack={() => setMethod(null)}
                    onDraft={handleCreateAgentFromDraft}
                    saving={savingAgent}
                />
            )}

            {step === 'questions' && template && (
                <Questions
                    template={template}
                    answers={answers}
                    onChange={(k, v) => setAnswers(prev => ({ ...prev, [k]: v }))}
                    onBack={goBack}
                    onNext={handleCreateAgent}
                    saving={savingAgent}
                />
            )}

            {step === 'connect' && (
                <ConnectWA
                    qr={qrLink}
                    connected={waConnected}
                    phone={waPhone}
                    onStart={startWaConnect}
                    onBack={goBack}
                    onNext={handleStartTest}
                    onGoLiveDirect={handleGoLiveDirect}
                    testNumber={testNumber}
                    setTestNumber={setTestNumber}
                    fallbackNumber={fallbackNumber}
                    setFallbackNumber={setFallbackNumber}
                />
            )}

            {step === 'test' && (
                <SelfTest
                    phone={waPhone}
                    testNumber={testNumber}
                    detected={testDetected}
                    lastMessage={testMessage}
                    onContinue={() => setStep('done')}
                />
            )}

            {step === 'done' && (
                <Done
                    onGoLive={handleGoLive}
                    onStayInTest={handleStayInTest}
                />
            )}
        </>
    );
}

// ────────────────────────────────────────────────────────────────────────────
// Step components. Each step is one Card: a title (the page's only h1), one
// step of work in the body, and the step's actions in the footer.
// ────────────────────────────────────────────────────────────────────────────

/** CardHeader renders h2/h3 only. The step title is this page's one h1, in the same layout. */
function StepHeader({ title, description }: { title: ReactNode; description?: ReactNode }) {
    return (
        <div className="px-5 pt-5">
            <h1 className="text-lg font-semibold text-ink">{title}</h1>
            {description && <p className="mt-1 text-sm text-ink-soft">{description}</p>}
        </div>
    );
}

function BackButton({ onClick, disabled }: { onClick: () => void; disabled?: boolean }) {
    const tc = useT('common');
    return (
        <Button variant="ghost" leadingIcon={<ArrowLeft />} onClick={onClick} disabled={disabled}>
            {tc('actions.back')}
        </Button>
    );
}

function Welcome({ onNext }: { onNext: () => void }) {
    const t = useT('onboarding');
    return (
        <Card>
            <StepHeader title={t('welcome.title')} description={t('welcome.subtitle')} />
            <CardBody>
                <ol className="space-y-4">
                    {STAGES.map((s, i) => (
                        <li key={s.id} className="flex gap-3">
                            <span
                                aria-hidden
                                className="flex size-6 shrink-0 items-center justify-center rounded-badge border text-xs font-medium tabular-nums text-ink-muted"
                            >
                                {i + 1}
                            </span>
                            <div className="min-w-0">
                                <p className="text-sm font-semibold text-ink">{t(s.name)}</p>
                                <p className="mt-0.5 text-sm text-ink-soft">{t(s.text)}</p>
                            </div>
                        </li>
                    ))}
                </ol>
            </CardBody>
            <CardFooter>
                <Button variant="primary" onClick={onNext}>
                    {t('welcome.start')}
                </Button>
            </CardFooter>
        </Card>
    );
}

function MethodChooser({
    onPick, onBack, language, setLanguage,
}: {
    onPick: (m: 'template' | 'chat') => void;
    onBack: () => void;
    language: string;
    setLanguage: (l: string) => void;
}) {
    const t = useT('onboarding');
    const options = [
        { id: 'chat', title: t('method.chatTitle'), text: t('method.chatText') },
        { id: 'template', title: t('method.templateTitle'), text: t('method.templateText') },
    ] as const;
    return (
        <Card>
            <StepHeader title={t('method.title')} description={t('method.subtitle')} />
            <CardBody className="space-y-6">
                <Field label={t('method.languageLabel')} hint={t('method.languageHint')} group>
                    <SegmentedControl
                        aria-label={t('method.languageLabel')}
                        // Phones: one option per row, so "Bahasa Indonesia" never wraps the group onto a ragged second line.
                        className={SEGMENTED_STACK}
                        value={language}
                        onValueChange={setLanguage}
                        options={LANGUAGES.map(l => ({ value: l.value, label: t(l.labelKey) }))}
                    />
                </Field>

                <section aria-labelledby="onboarding-method-how">
                    <h2 id="onboarding-method-how" className="mb-1.5 text-sm font-medium text-ink">
                        {t('method.howLabel')}
                    </h2>
                    <div className="grid gap-4 sm:grid-cols-2">
                        {options.map(o => (
                            <CardButton key={o.id} onClick={() => onPick(o.id)}>
                                <span className="flex w-full items-center justify-between gap-2">
                                    <span className="text-sm font-semibold text-ink">{o.title}</span>
                                    <ArrowRight aria-hidden className="size-4 shrink-0 text-ink-soft" />
                                </span>
                                <span className="mt-1 text-sm text-ink-soft">{o.text}</span>
                            </CardButton>
                        ))}
                    </div>
                </section>
            </CardBody>
            <CardFooter className="sm:justify-between">
                <BackButton onClick={onBack} />
            </CardFooter>
        </Card>
    );
}

// `content` goes to the AI; `display` (when set) is the short bubble text so
// extracted document text never lands in the visible chat. The greeting and the
// attachment note are rendered from the dictionary instead, so they follow the
// UI language while the AI keeps receiving the same English history.
type BuilderMsg = {
    role: 'user' | 'assistant';
    content: string;
    display?: string;
    greeting?: boolean;
    attachedNames?: string[];
};
// previewUrl: an object URL for an image's thumbnail, display only.
type WizardAttachment = { id: string; file: File; kind: 'document' | 'image'; caption: string; previewUrl?: string };
type Draft = { name?: string; description?: string; system_prompt?: string; knowledge_base?: string };

// The opening turn sent to the setup assistant as history. It stays English like
// the [Attached …] markers below; the operator sees builder.greeting instead.
const BUILDER_GREETING_FOR_AI =
    "Hi, I'll help you set up an AI agent that replies to your customers on WhatsApp. Tell me about your business and what the agent should handle, in your own words. You can also attach documents or images the agent should know about.";

function WizardBuilder({
    onBack, onDraft, saving,
}: {
    onBack: () => void;
    onDraft: (draft: Draft, attachments: WizardAttachment[]) => void;
    saving: boolean;
}) {
    const t = useT('onboarding');
    const [messages, setMessages] = useState<BuilderMsg[]>([
        { role: 'assistant', content: BUILDER_GREETING_FOR_AI, greeting: true },
    ]);
    const [input, setInput] = useState('');
    const [sending, setSending] = useState(false);
    const [handedOff, setHandedOff] = useState(false);
    const [attachments, setAttachments] = useState<WizardAttachment[]>([]);
    const [announcedIds, setAnnouncedIds] = useState<string[]>([]);
    const [readingDoc, setReadingDoc] = useState(false);
    const [draft, setDraft] = useState<Draft | null>(null);
    const scrollRef = useRef<HTMLDivElement | null>(null);

    const addFiles = (files: FileList | null) => {
        if (!files) return;
        const added: WizardAttachment[] = Array.from(files).map(f => ({
            id: `${f.name}-${f.size}-${Math.random().toString(36).slice(2)}`,
            file: f,
            kind: f.type.startsWith('image/') ? 'image' : 'document',
            caption: f.name.replace(/\.[^.]+$/, ''),
            previewUrl: f.type.startsWith('image/') ? URL.createObjectURL(f) : undefined,
        }));
        setAttachments(prev => [...prev, ...added]);
    };
    const removeAttachment = (id: string) => {
        const gone = attachments.find(a => a.id === id);
        if (gone?.previewUrl) URL.revokeObjectURL(gone.previewUrl);
        setAttachments(prev => prev.filter(a => a.id !== id));
    };
    const setCaption = (id: string, caption: string) =>
        setAttachments(prev => prev.map(a => (a.id === id ? { ...a, caption } : a)));

    // Free the thumbnails' object URLs when the builder goes away.
    const attachmentsRef = useRef(attachments);
    useEffect(() => { attachmentsRef.current = attachments; }, [attachments]);
    useEffect(() => () => {
        attachmentsRef.current.forEach(a => { if (a.previewUrl) URL.revokeObjectURL(a.previewUrl); });
    }, []);

    useEffect(() => {
        scrollRef.current?.scrollTo({ top: scrollRef.current.scrollHeight, behavior: 'smooth' });
    }, [messages, sending]);

    const send = async () => {
        if (sending || handedOff) return;
        const text = input.trim();
        // New attachments since the last turn. Document text is extracted
        // server-side and fed to the AI inline so it can read it; images can't be
        // read here, so we only announce their names.
        const newAtts = attachments.filter(a => !announcedIds.includes(a.id));
        if (!text && newAtts.length === 0) return;

        setInput('');
        if (newAtts.length > 0) setAnnouncedIds(prev => [...prev, ...newAtts.map(a => a.id)]);
        setSending(true);

        const blocks: string[] = [];
        const hasDocs = newAtts.some(a => a.kind === 'document');
        if (hasDocs) setReadingDoc(true);
        for (const att of newAtts) {
            if (att.kind === 'image') {
                blocks.push(`[Attached image: ${att.file.name}]`);
                continue;
            }
            try {
                const fd = new FormData();
                fd.append('file', att.file);
                const pr = await api.post('/agents/wizard/parse', fd, {
                    headers: { 'Content-Type': 'multipart/form-data' },
                });
                const docText: string = (pr.data?.text || '').trim();
                const trunc = pr.data?.truncated ? '\n[...document truncated...]' : '';
                blocks.push(docText
                    ? `[Attached document: ${att.file.name}]\n${docText}${trunc}`
                    : `[Attached document: ${att.file.name}] (no readable text found)`);
            } catch (e) {
                console.error('Failed to parse wizard document', att.file.name, e);
                blocks.push(`[Attached document: ${att.file.name}] (could not be read automatically)`);
            }
        }
        if (hasDocs) setReadingDoc(false);

        const content = [text, ...blocks].filter(Boolean).join('\n\n');
        const userMsg: BuilderMsg = newAtts.length > 0
            ? { role: 'user', content, display: text, attachedNames: newAtts.map(a => a.file.name) }
            : { role: 'user', content };
        const next: BuilderMsg[] = [...messages, userMsg];
        setMessages(next);
        try {
            const res = await api.post('/agents/wizard/chat', {
                messages: next.map(m => ({ role: m.role, content: m.content })),
            });
            const reply: string = res.data?.reply || '';
            const newDraft = res.data?.draft as Draft | null;
            if (reply) setMessages(prev => [...prev, { role: 'assistant', content: reply }]);
            // The wizard keeps refining a draft each turn; we DON'T auto-create.
            // The operator stays in control and clicks "Create agent" when happy.
            if (newDraft && newDraft.system_prompt) {
                setDraft(newDraft);
            }
        } catch (err) {
            toast.error(t('errors.assistant'));
        } finally {
            setSending(false);
            setReadingDoc(false);
        }
    };

    const bubbleText = (m: BuilderMsg): string => {
        if (m.greeting) return t('builder.greeting');
        if (!m.attachedNames?.length) return m.display ?? m.content;
        const note = t('builder.attachedNote', {
            count: m.attachedNames.length,
            names: m.attachedNames.join(', '),
        });
        return m.display ? `${m.display}\n\n${note}` : note;
    };

    const busy = sending || handedOff || saving;
    const readyDraft = draft && draft.system_prompt ? draft : null;
    const hasUnannounced = attachments.some(a => !announcedIds.includes(a.id));

    return (
        <Card>
            <StepHeader title={t('builder.title')} description={t('builder.subtitle')} />
            <CardBody className="space-y-4">
                <div
                    ref={scrollRef}
                    role="log"
                    aria-label={t('builder.title')}
                    className="max-h-[60vh] min-h-64 overflow-y-auto rounded-card bg-surface-muted p-4"
                >
                    {messages.map((m, i) => {
                        // Sender label on the first bubble of each run; space-y-1 within a run, mt-4 between runs.
                        const firstOfRun = i === 0 || messages[i - 1].role !== m.role;
                        return (
                            <ChatBubble
                                key={i}
                                direction={m.role === 'user' ? 'out' : 'in'}
                                sender={m.role === 'assistant' && firstOfRun ? { kind: 'ai' } : undefined}
                                className={i === 0 ? undefined : firstOfRun ? 'mt-4' : 'mt-1'}
                            >
                                {/* The model answers in Markdown; what the operator typed stays literal. */}
                                {m.role === 'assistant'
                                    ? <FormattedText syntax="markdown" text={bubbleText(m)} />
                                    : <span className="whitespace-pre-wrap">{bubbleText(m)}</span>}
                            </ChatBubble>
                        );
                    })}
                    {(sending || saving) && (
                        <ChatTyping
                            className="mt-4"
                            label={saving ? t('builder.creating') : readingDoc ? t('builder.reading') : t('builder.thinking')}
                        />
                    )}
                </div>

                <ChatComposer
                    value={input}
                    onValueChange={setInput}
                    onSend={send}
                    aria-label={t('builder.composerLabel')}
                    placeholder={t('builder.inputPlaceholder')}
                    sendLabel={t('builder.sendLabel')}
                    // Only text, or files the assistant hasn't been told about yet, can be sent.
                    canSend={!busy && (input.trim() !== '' || hasUnannounced)}
                    sending={sending}
                    disabled={handedOff || saving}
                    attach={
                        <FileButton
                            iconOnly
                            variant="ghost"
                            aria-label={t('builder.attachTitle')}
                            leadingIcon={<Paperclip />}
                            multiple
                            accept="image/*,.pdf,.doc,.docx,.txt,.md,.csv,.xlsx,.ppt,.pptx"
                            disabled={busy}
                            onFiles={addFiles}
                        />
                    }
                    attachments={attachments.length > 0 && attachments.map(att => (
                        <ComposerAttachment
                            key={att.id}
                            kind={att.kind === 'image' ? 'image' : 'file'}
                            previewSrc={att.previewUrl}
                            name={att.file.name}
                            removeLabel={t('builder.removeAttachment', { name: att.file.name })}
                            onRemove={() => { if (!busy) removeAttachment(att.id); }}
                        >
                            {att.kind === 'image' && (
                                <Input
                                    size="sm"
                                    className="mt-1.5"
                                    value={att.caption}
                                    onChange={e => setCaption(att.id, e.target.value)}
                                    aria-label={t('builder.captionLabel')}
                                    placeholder={t('builder.captionPlaceholder')}
                                />
                            )}
                        </ComposerAttachment>
                    ))}
                    hint={t(INTEGRATIONS_ENABLED ? 'builder.hintIntegrations' : 'builder.hint')}
                />

                <section aria-labelledby="onboarding-draft" className="space-y-2 border-t pt-4">
                    <h2 id="onboarding-draft" className="text-sm font-medium text-ink">
                        {t('builder.draftLabel')}
                    </h2>
                    {readyDraft ? (
                        <div className="space-y-1 rounded-card bg-surface-muted p-4">
                            <p className="text-sm font-semibold text-ink">{readyDraft.name || t('builder.defaultAgentName')}</p>
                            {readyDraft.description && <p className="text-sm text-ink-muted">{readyDraft.description}</p>}
                            <details className="pt-1">
                                <summary className={cn('w-fit cursor-pointer rounded-badge text-sm font-medium text-brand', focusRing)}>
                                    {t('builder.showInstructions')}
                                </summary>
                                <div className="mt-2 max-h-60 overflow-y-auto whitespace-pre-wrap text-sm text-ink-muted [overflow-wrap:anywhere]">
                                    {readyDraft.system_prompt}
                                </div>
                            </details>
                        </div>
                    ) : (
                        <p className="text-sm text-ink-soft">{t('builder.draftPending')}</p>
                    )}
                </section>
            </CardBody>
            <CardFooter className="sm:justify-between">
                <BackButton onClick={onBack} disabled={busy} />
                <Button
                    variant="primary"
                    loading={saving}
                    disabled={!readyDraft || (busy && !saving)}
                    onClick={() => readyDraft && onDraft(readyDraft, attachments)}
                >
                    {saving ? t('builder.creating') : t('builder.createFromDraft')}
                </Button>
            </CardFooter>
        </Card>
    );
}

function TemplatePicker({
    selectedId, onSelect, onBack, onNext,
}: {
    selectedId: string | null;
    onSelect: (id: string) => void;
    onBack: () => void;
    onNext: () => void;
}) {
    const t = useT('onboarding');
    const tc = useT('common');
    return (
        <Card>
            <StepHeader title={t('picker.title')} description={t('picker.subtitle')} />
            <CardBody>
                <div className="grid gap-4 sm:grid-cols-2">
                    {AGENT_TEMPLATES.map(tpl => (
                        <CardButton key={tpl.id} selected={selectedId === tpl.id} onClick={() => onSelect(tpl.id)}>
                            <span className="text-sm font-semibold text-ink">{tpl.name}</span>
                            <span className="mt-1 text-sm text-ink-soft">{tpl.description}</span>
                        </CardButton>
                    ))}
                </div>
            </CardBody>
            <CardFooter className="sm:justify-between">
                <BackButton onClick={onBack} />
                <Button variant="primary" disabled={!selectedId} onClick={onNext}>
                    {tc('actions.continue')}
                </Button>
            </CardFooter>
        </Card>
    );
}

function Questions({
    template, answers, onChange, onBack, onNext, saving,
}: {
    template: AgentTemplate;
    answers: Record<string, string>;
    onChange: (k: string, v: string) => void;
    onBack: () => void;
    onNext: () => void;
    saving: boolean;
}) {
    const t = useT('onboarding');
    const roleKey = ROLE_KEYS[template.id];
    return (
        <Card>
            <StepHeader
                title={t('questions.title', { role: roleKey ? t(roleKey) : template.name.toLowerCase() })}
                description={t('questions.subtitle')}
            />
            <CardBody className="space-y-4">
                {template.questions.map(q =>
                    q.type === 'choice' ? (
                        <Field key={q.key} label={q.label} hint={q.helper} group>
                            <SegmentedControl
                                aria-label={q.label}
                                className={SEGMENTED_GRID}
                                value={answers[q.key] || ''}
                                onValueChange={v => onChange(q.key, v)}
                                options={(q.choices ?? []).map(c => ({ value: c, label: choiceLabel(c) }))}
                            />
                        </Field>
                    ) : (
                        <Field key={q.key} label={q.label} hint={q.helper}>
                            {q.type === 'textarea' ? (
                                <Textarea
                                    rows={3}
                                    value={answers[q.key] || ''}
                                    onChange={e => onChange(q.key, e.target.value)}
                                    placeholder={q.placeholder}
                                />
                            ) : (
                                <Input
                                    value={answers[q.key] || ''}
                                    onChange={e => onChange(q.key, e.target.value)}
                                    placeholder={q.placeholder}
                                />
                            )}
                        </Field>
                    ),
                )}
            </CardBody>
            <CardFooter className="sm:justify-between">
                <BackButton onClick={onBack} />
                <Button variant="primary" loading={saving} onClick={onNext}>
                    {saving ? t('questions.submitting') : t('questions.submit')}
                </Button>
            </CardFooter>
        </Card>
    );
}

// What Relay does with a linked number, shown before the QR. Each line is a
// fact about the backend (see the comment on connect.facts in the dictionary).
const CONNECT_FACTS: { label: TKey<'onboarding'>; text: TKey<'onboarding'> }[] = [
    { label: 'connect.facts.copiedLabel', text: 'connect.facts.copiedText' },
    { label: 'connect.facts.ignoredLabel', text: 'connect.facts.ignoredText' },
    { label: 'connect.facts.repliesLabel', text: 'connect.facts.repliesText' },
    { label: 'connect.facts.disconnectLabel', text: 'connect.facts.disconnectText' },
];

function ConnectWA({
    qr, connected, phone, onStart, onBack, onNext, onGoLiveDirect, testNumber, setTestNumber, fallbackNumber, setFallbackNumber,
}: {
    qr: string | null;
    connected: boolean;
    phone: string;
    onStart: () => Promise<void>;
    onBack: () => void;
    onNext: () => void;
    onGoLiveDirect: () => void;
    testNumber: string;
    setTestNumber: (s: string) => void;
    fallbackNumber: string;
    setFallbackNumber: (s: string) => void;
}) {
    const t = useT('onboarding');
    const [requesting, setRequesting] = useState(false);
    // The fallback field shows its error only after the user has left it (or tried to go live), never on arrival.
    const [fallbackTouched, setFallbackTouched] = useState(false);

    const requestQr = async () => {
        setRequesting(true);
        try { await onStart(); } finally { setRequesting(false); }
    };

    // Connected form takes priority — after a refresh we may know the channel is
    // connected before a QR has been (re)requested.
    if (connected) {
        const fallbackError = fallbackTouched && !fallbackNumber.trim() ? t('connect.fallbackError') : undefined;
        const canContinue = !!testNumber.trim() && !!fallbackNumber.trim();
        return (
            <Card>
                <StepHeader title={t('connect.testTitle')} description={t('connect.testText')} />
                <CardBody className="space-y-4">
                    <Notice tone="success" role="status" title={phone ? t('connect.connectedWithPhone', { phone }) : t('connect.connected')}>
                        {t('connect.syncing')}
                    </Notice>
                    <Field label={t('connect.testLabel')} hint={t('connect.testHint')}>
                        <Input
                            prefixText="+"
                            inputMode="tel"
                            autoComplete="off"
                            value={testNumber}
                            onChange={e => setTestNumber(e.target.value)}
                            placeholder={t('connect.phonePlaceholder')}
                        />
                    </Field>
                    <Field label={t('connect.fallbackLabel')} hint={t('connect.fallbackHelp')} error={fallbackError} required>
                        <Input
                            prefixText="+"
                            inputMode="tel"
                            autoComplete="off"
                            value={fallbackNumber}
                            onChange={e => setFallbackNumber(e.target.value)}
                            onBlur={() => setFallbackTouched(true)}
                            placeholder={t('connect.phonePlaceholder')}
                        />
                    </Field>
                    {/* Why the main action is disabled, said next to it rather than only by its look. */}
                    {!canContinue && <p className="text-sm text-ink-soft">{t('connect.continueHint')}</p>}
                </CardBody>
                <CardFooter className="sm:justify-between">
                    <BackButton onClick={onBack} />
                    <div className="flex flex-col-reverse gap-2 sm:flex-row">
                        <Button onClick={() => { setFallbackTouched(true); onGoLiveDirect(); }}>
                            {t('connect.goLiveNow')}
                        </Button>
                        <Button variant="primary" disabled={!canContinue} onClick={onNext}>
                            {t('connect.continueToTest')}
                        </Button>
                    </div>
                </CardFooter>
            </Card>
        );
    }

    if (!qr) {
        return (
            <Card>
                <StepHeader title={t('connect.title')} description={t('connect.intro')} />
                <CardBody className="space-y-4">
                    <dl className="divide-y rounded-card bg-surface-muted px-4">
                        {CONNECT_FACTS.map(f => (
                            <div key={f.label} className="py-3 sm:grid sm:grid-cols-[10rem,1fr] sm:gap-4">
                                <dt className="text-sm font-medium text-ink">{t(f.label)}</dt>
                                <dd className="mt-0.5 text-sm text-ink-muted sm:mt-0">{t(f.text)}</dd>
                            </div>
                        ))}
                    </dl>
                    <Notice tone="warning" title={t('connect.unofficialTitle')}>
                        {t.rich('connect.unofficialText', {
                            terms: chunks => (
                                <Link href="/terms" target="_blank" rel="noopener noreferrer" className="rounded-badge focus-ring">
                                    {chunks}
                                </Link>
                            ),
                        })}
                    </Notice>
                </CardBody>
                <CardFooter className="sm:justify-between">
                    <BackButton onClick={onBack} />
                    <Button variant="primary" leadingIcon={<QrCode />} loading={requesting} onClick={requestQr}>
                        {t('connect.showQr')}
                    </Button>
                </CardFooter>
            </Card>
        );
    }

    // Not connected yet and a QR is available → show the scan screen.
    return (
        <Card>
            <StepHeader title={t('connect.scanTitle')} description={t('connect.scanIntro')} />
            <CardBody>
                {/* Phones only, above the code: a phone can't scan the screen it is showing the code on.
                    (mb-4 rather than space-y on the body, so no gap is left above the code where it's hidden.) */}
                <Notice tone="info" className="mb-4 sm:hidden">{t('connect.sameDeviceHint')}</Notice>
                <div className="flex flex-col items-center gap-6 sm:flex-row sm:items-start">
                    <div className={'shrink-0 rounded-card border bg-white p-3' /* design-exception: a QR code needs a white quiet zone in dark mode too */}>
                        <img src={qr} alt={t('connect.qrAlt')} className="size-52 object-contain" />
                    </div>
                    <div className="w-full min-w-0 space-y-4 sm:pt-1">
                        <ol className="list-decimal space-y-2 pl-5 text-sm text-ink marker:text-ink-soft">
                            <li>{t('connect.scanSteps.open')}</li>
                            <li>{t('connect.scanSteps.menu')}</li>
                            <li>{t('connect.scanSteps.link')}</li>
                        </ol>
                        <Spinner label={t('connect.waiting')} />
                    </div>
                </div>
            </CardBody>
            <CardFooter className="sm:justify-between">
                <BackButton onClick={onBack} />
            </CardFooter>
        </Card>
    );
}

function SelfTest({
    phone, testNumber, detected, lastMessage, onContinue,
}: {
    phone: string;
    testNumber: string;
    detected: boolean;
    lastMessage: string;
    onContinue: () => void;
}) {
    const t = useT('onboarding');
    const bold = (chunks: ReactNode) => <span className="font-semibold text-ink">{chunks}</span>;
    return (
        <Card>
            <StepHeader
                title={t('test.title')}
                description={phone
                    ? t.rich('test.instructionsWithPhone', { from: testNumber, to: phone, b: bold })
                    : t.rich('test.instructions', { from: testNumber, b: bold })}
            />
            <CardBody className="space-y-4">
                {!detected ? (
                    <div role="status" className="flex items-start gap-3 rounded-card bg-surface-muted p-4">
                        <span className="mt-0.5 shrink-0 text-ink-soft"><Spinner /></span>
                        <div className="min-w-0">
                            <p className="text-sm font-medium text-ink">{t('test.waitingTitle')}</p>
                            <p className="mt-0.5 text-sm text-ink-soft">{t('test.waitingText')}</p>
                        </div>
                    </div>
                ) : (
                    <>
                        <Notice tone="success" role="status" title={t('test.success')}>
                            {t('test.successText')}
                        </Notice>
                        {lastMessage && (
                            <div className="rounded-card bg-surface-muted p-4">
                                <ChatBubble direction="in" sender={{ kind: 'contact', label: `+${testNumber}` }}>
                                    {lastMessage.slice(0, 120)}{lastMessage.length > 120 ? '…' : ''}
                                </ChatBubble>
                            </div>
                        )}
                    </>
                )}
            </CardBody>
            <CardFooter>
                <Button variant={detected ? 'primary' : 'secondary'} onClick={onContinue}>
                    {detected ? t('test.continue') : t('test.skip')}
                </Button>
            </CardFooter>
        </Card>
    );
}

function Done({
    onGoLive, onStayInTest,
}: {
    onGoLive: () => void;
    onStayInTest: () => void;
}) {
    const t = useT('onboarding');
    return (
        <Card>
            <StepHeader
                title={t('done.title')}
                description={t.rich('done.text', { strong: chunks => <span className="font-semibold text-ink">{chunks}</span> })}
            />
            <CardBody>
                <Notice tone="warning" title={t('done.warningTitle')}>
                    {t('done.warningText')}
                </Notice>
            </CardBody>
            <CardFooter>
                <Button onClick={onStayInTest}>{t('done.stayInTest')}</Button>
                <Button variant="primary" onClick={onGoLive}>{t('done.goLive')}</Button>
            </CardFooter>
        </Card>
    );
}

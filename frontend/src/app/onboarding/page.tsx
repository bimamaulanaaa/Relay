'use client';

import { useEffect, useRef, useState, type ReactNode } from 'react';
import { useRouter } from 'next/navigation';
import {
    Sparkles, ArrowRight, ArrowLeft, QrCode, Phone, MessageSquare, Bot,
    CheckCircle2, Loader2, ShieldCheck, AlertTriangle, Send, LayoutGrid,
    Paperclip, ImageIcon, FileText, X,
} from 'lucide-react';
import api from '@/lib/api';
import ThemeToggle from '@/components/ThemeToggle';
import LanguageSwitcher from '@/components/LanguageSwitcher';
import { toast, confirmDialog } from '@/lib/toast';
import {
    AGENT_TEMPLATES, getTemplate, defaultAgentName, choiceLabel,
    type AgentTemplate,
} from '@/lib/agentTemplates';
import { FormattedText } from '@/lib/formatMessage';
import { INTEGRATIONS_ENABLED } from '@/lib/features';
import { useT } from '@/lib/i18n/client';
import type { TKey } from '@/lib/i18n/types';

type Step = 'welcome' | 'template' | 'questions' | 'connect' | 'test' | 'done';

const STEP_ORDER: Step[] = ['welcome', 'template', 'questions', 'connect', 'test', 'done'];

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

// `value` is persisted and written into the agent's instructions (see
// applyLanguage), so it stays English; only the button label is translated.
const LANGUAGES = [
    { value: 'Bahasa Indonesia', labelKey: 'method.languages.indonesian' },
    { value: 'English', labelKey: 'method.languages.english' },
    { value: 'Auto (match the customer)', labelKey: 'method.languages.auto' },
] as const;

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

export default function Onboarding() {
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

    const clearPersisted = () => {
        try { localStorage.removeItem(STORAGE_KEY); } catch { /* ignore */ }
    };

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

    // Item 12: skip the test entirely and go straight to live.
    const handleGoLiveDirect = async () => {
        if (normalizePhone(fallbackNumber).length < 8) {
            toast.error(t('errors.fallbackRequired'));
            return;
        }
        const ok = await confirmDialog({
            title: t('confirm.goLiveNowTitle'),
            message: t('confirm.goLiveNowMessage'),
            confirmLabel: t('confirm.goLive'),
            danger: true,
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

    const handleSkip = () => { clearPersisted(); router.push('/inbox'); };

    return (
        <div className="min-h-screen bg-surface-muted relative">
            {/* Top bar */}
            <div className="absolute top-4 left-4 right-4 flex items-center justify-between z-10">
                <div className="flex items-center gap-2">
                    <div className="w-8 h-8 rounded-lg bg-white flex items-center justify-center overflow-hidden ring-1 ring-surface-border">
                        {/* eslint-disable-next-line @next/next/no-img-element */}
                        <img src="/logo.png" alt="Relay" className="w-full h-full object-cover scale-150" />
                    </div>
                    <span className="text-sm font-semibold text-ink">Relay</span>
                </div>
                <div className="flex items-center gap-2">
                    <button
                        onClick={handleSkip}
                        className="text-xs font-medium text-ink-soft hover:text-ink px-3 py-1.5 rounded-lg hover:bg-surface transition-colors"
                    >
                        {t('header.skip')}
                    </button>
                    <LanguageSwitcher />
                    <ThemeToggle />
                </div>
            </div>

            <div className="max-w-2xl mx-auto pt-24 pb-16 px-4">
                <ProgressBar step={step} />

                <div className="mt-8 bg-surface rounded-2xl shadow-soft border border-surface-border p-8 sm:p-10">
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
                </div>
            </div>
        </div>
    );
}

// ────────────────────────────────────────────────────────────────────────────
// Step components
// ────────────────────────────────────────────────────────────────────────────

function ProgressBar({ step }: { step: Step }) {
    const t = useT('onboarding');
    const idx = STEP_ORDER.indexOf(step);
    const pct = ((idx) / (STEP_ORDER.length - 1)) * 100;
    return (
        <div className="space-y-2">
            <div className="flex items-center justify-between text-xs font-medium text-ink-soft">
                <span>{t('progress.step', { current: idx + 1, total: STEP_ORDER.length })}</span>
                <span>{t('progress.complete', { percent: Math.round(pct) })}</span>
            </div>
            <div className="h-1.5 bg-surface-sunken rounded-full overflow-hidden">
                <div
                    className="h-full bg-brand-500 transition-all duration-300"
                    style={{ width: `${pct}%` }}
                />
            </div>
        </div>
    );
}

function Welcome({ onNext }: { onNext: () => void }) {
    const t = useT('onboarding');
    return (
        <div className="text-center">
            <div className="w-14 h-14 rounded-2xl bg-brand-500 mx-auto mb-5 flex items-center justify-center shadow-soft">
                <Sparkles className="w-7 h-7 text-white" />
            </div>
            <h1 className="text-2xl font-bold text-ink mb-2 tracking-tight">{t('welcome.title')}</h1>
            <p className="text-ink-muted leading-relaxed mb-8">
                {t('welcome.subtitle')}
            </p>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 mb-8 text-left">
                <div className="p-4 rounded-xl bg-surface-muted border border-surface-border">
                    <Bot className="w-5 h-5 text-brand-600 mb-2" />
                    <div className="text-sm font-semibold text-ink">{t('welcome.buildTitle')}</div>
                    <div className="text-xs text-ink-soft mt-0.5">{t('welcome.buildText')}</div>
                </div>
                <div className="p-4 rounded-xl bg-surface-muted border border-surface-border">
                    <Phone className="w-5 h-5 text-brand-600 mb-2" />
                    <div className="text-sm font-semibold text-ink">{t('welcome.connectTitle')}</div>
                    <div className="text-xs text-ink-soft mt-0.5">{t('welcome.connectText')}</div>
                </div>
                <div className="p-4 rounded-xl bg-surface-muted border border-surface-border">
                    <MessageSquare className="w-5 h-5 text-brand-600 mb-2" />
                    <div className="text-sm font-semibold text-ink">{t('welcome.testTitle')}</div>
                    <div className="text-xs text-ink-soft mt-0.5">{t('welcome.testText')}</div>
                </div>
            </div>

            <button
                onClick={onNext}
                className="px-6 py-3 bg-brand-500 hover:bg-brand-600 text-white font-semibold rounded-xl shadow-soft transition-colors inline-flex items-center gap-2"
            >
                {t('welcome.start')}
                <ArrowRight className="w-4 h-4" />
            </button>
        </div>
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
    const tc = useT('common');
    return (
        <div>
            <h2 className="text-xl font-bold text-ink tracking-tight mb-1">{t('method.title')}</h2>
            <p className="text-sm text-ink-soft mb-4">{t('method.subtitle')}</p>

            <div className="mb-6 p-4 rounded-xl bg-surface-muted border border-surface-border">
                <label className="block text-sm font-semibold text-ink mb-2">{t('method.languageLabel')}</label>
                <div className="flex flex-wrap gap-2">
                    {LANGUAGES.map(l => (
                        <button
                            key={l.value}
                            type="button"
                            onClick={() => setLanguage(l.value)}
                            className={
                                'px-3 py-1.5 rounded-lg text-sm font-medium border transition-colors ' +
                                (language === l.value
                                    ? 'border-brand-500 bg-brand-50 text-brand-700'
                                    : 'border-surface-border bg-surface text-ink-muted hover:bg-surface-muted')
                            }
                        >
                            {t(l.labelKey)}
                        </button>
                    ))}
                </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 mb-8">
                <button
                    onClick={() => onPick('chat')}
                    className="text-left p-5 rounded-xl border-2 border-brand-500 bg-brand-50 hover:bg-brand-100 transition-all"
                >
                    <div className="w-10 h-10 rounded-xl bg-brand-500 text-white flex items-center justify-center mb-3">
                        <Sparkles className="w-5 h-5" />
                    </div>
                    <div className="text-sm font-semibold text-ink flex items-center gap-2">
                        {t('method.chatTitle')}
                        <span className="text-[10px] font-bold text-brand-700 bg-brand-100 border border-brand-300 px-1.5 py-0.5 rounded uppercase tracking-wide">{t('method.recommended')}</span>
                    </div>
                    <div className="text-xs text-ink-soft mt-1 leading-relaxed">{t('method.chatText')}</div>
                </button>

                <button
                    onClick={() => onPick('template')}
                    className="text-left p-5 rounded-xl border-2 border-surface-border bg-surface hover:border-brand-300 hover:bg-surface-muted transition-all"
                >
                    <div className="w-10 h-10 rounded-xl bg-surface-muted text-brand-600 ring-1 ring-surface-border flex items-center justify-center mb-3">
                        <LayoutGrid className="w-5 h-5" />
                    </div>
                    <div className="text-sm font-semibold text-ink">{t('method.templateTitle')}</div>
                    <div className="text-xs text-ink-soft mt-1 leading-relaxed">{t('method.templateText')}</div>
                </button>
            </div>

            <div className="border-t border-surface-border -mx-8 sm:-mx-10 px-8 sm:px-10 pt-6">
                <button onClick={onBack} className="text-sm font-medium text-ink-soft hover:text-ink inline-flex items-center gap-1">
                    <ArrowLeft className="w-4 h-4" /> {tc('actions.back')}
                </button>
            </div>
        </div>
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
type WizardAttachment = { id: string; file: File; kind: 'document' | 'image'; caption: string };

// The opening turn sent to the setup assistant as history. It stays English like
// the [Attached …] markers below; the operator sees builder.greeting instead.
const BUILDER_GREETING_FOR_AI =
    "Hi! I can help you build any kind of AI agent — support, sales, bookings, an FAQ bot, a personal assistant, whatever you have in mind. Tell me what you'd like it to do, in your own words. You can also attach documents or images to give it knowledge.";

function WizardBuilder({
    onBack, onDraft, saving,
}: {
    onBack: () => void;
    onDraft: (
        draft: { name?: string; description?: string; system_prompt?: string; knowledge_base?: string },
        attachments: WizardAttachment[],
    ) => void;
    saving: boolean;
}) {
    const t = useT('onboarding');
    const tc = useT('common');
    const [messages, setMessages] = useState<BuilderMsg[]>([
        { role: 'assistant', content: BUILDER_GREETING_FOR_AI, greeting: true },
    ]);
    const [input, setInput] = useState('');
    const [sending, setSending] = useState(false);
    const [handedOff, setHandedOff] = useState(false);
    const [attachments, setAttachments] = useState<WizardAttachment[]>([]);
    const [announcedIds, setAnnouncedIds] = useState<string[]>([]);
    const [readingDoc, setReadingDoc] = useState(false);
    const [draft, setDraft] = useState<{ name?: string; description?: string; system_prompt?: string; knowledge_base?: string } | null>(null);
    const scrollRef = useRef<HTMLDivElement | null>(null);

    const addFiles = (files: FileList | null) => {
        if (!files) return;
        const added: WizardAttachment[] = Array.from(files).map(f => ({
            id: `${f.name}-${f.size}-${Math.random().toString(36).slice(2)}`,
            file: f,
            kind: f.type.startsWith('image/') ? 'image' : 'document',
            caption: f.name.replace(/\.[^.]+$/, ''),
        }));
        setAttachments(prev => [...prev, ...added]);
    };
    const removeAttachment = (id: string) => setAttachments(prev => prev.filter(a => a.id !== id));
    const setCaption = (id: string, caption: string) =>
        setAttachments(prev => prev.map(a => (a.id === id ? { ...a, caption } : a)));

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
            const newDraft = res.data?.draft as {
                name?: string;
                description?: string;
                system_prompt?: string;
                knowledge_base?: string;
            } | null;
            if (reply) setMessages(prev => [...prev, { role: 'assistant', content: reply }]);
            // The wizard keeps refining a draft each turn; we DON'T auto-create.
            // The operator stays in control and clicks "Create Agent" when happy.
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

    return (
        <div>
            <h2 className="text-xl font-bold text-ink tracking-tight mb-1">{t('builder.title')}</h2>
            <p className="text-sm text-ink-soft mb-4">{t('builder.subtitle')}</p>

            <div
                ref={scrollRef}
                className="h-80 overflow-y-auto rounded-xl border border-surface-border bg-surface-muted/40 p-4 space-y-3"
            >
                {messages.map((m, i) => (
                    <div key={i} className={'flex ' + (m.role === 'user' ? 'justify-end' : 'justify-start')}>
                        <div
                            className={
                                'max-w-[85%] px-3.5 py-2.5 rounded-2xl text-sm leading-relaxed ' +
                                (m.role === 'user'
                                    ? 'bg-brand-500 text-white rounded-br-md whitespace-pre-wrap [overflow-wrap:anywhere]'
                                    : 'bg-surface text-ink border border-surface-border rounded-bl-md')
                            }
                        >
                            {/* The model answers in Markdown; what the operator typed stays literal. */}
                            {m.role === 'assistant'
                                ? <FormattedText syntax="markdown" text={bubbleText(m)} />
                                : bubbleText(m)}
                        </div>
                    </div>
                ))}
                {(sending || saving) && (
                    <div className="flex justify-start">
                        <div className="px-3.5 py-2.5 rounded-2xl bg-surface text-ink-soft border border-surface-border flex items-center gap-2">
                            <Loader2 className="w-4 h-4 animate-spin" />
                            <span className="text-sm font-medium">{saving ? t('builder.creating') : readingDoc ? t('builder.reading') : t('builder.thinking')}</span>
                        </div>
                    </div>
                )}
            </div>

            {attachments.length > 0 && (
                <div className="mt-3 space-y-2">
                    {attachments.map(att => (
                        <div key={att.id} className="flex items-center gap-2 bg-surface border border-surface-border rounded-xl px-3 py-2">
                            {att.kind === 'image' ? (
                                <ImageIcon className="w-4 h-4 text-brand-500 shrink-0" />
                            ) : (
                                <FileText className="w-4 h-4 text-brand-500 shrink-0" />
                            )}
                            <div className="flex-1 min-w-0">
                                <p className="text-xs font-semibold text-ink truncate">{att.file.name}</p>
                                {att.kind === 'image' && (
                                    <input
                                        value={att.caption}
                                        onChange={e => setCaption(att.id, e.target.value)}
                                        placeholder={t('builder.captionPlaceholder')}
                                        className="mt-1 w-full text-[11px] px-2 py-1 bg-surface-muted border border-surface-border rounded-lg text-ink placeholder:text-ink-faint focus:outline-none focus:ring-1 focus:ring-brand-200"
                                    />
                                )}
                            </div>
                            <button
                                onClick={() => removeAttachment(att.id)}
                                disabled={busy}
                                className="p-1 text-ink-faint hover:text-ink hover:bg-surface-muted rounded-lg transition-colors shrink-0 disabled:opacity-50"
                            >
                                <X className="w-3.5 h-3.5" />
                            </button>
                        </div>
                    ))}
                </div>
            )}

            {draft && draft.system_prompt && (
                <button
                    onClick={() => onDraft(draft, attachments)}
                    disabled={busy}
                    className="mt-3 w-full py-3.5 px-6 bg-emerald-600 hover:bg-emerald-700 disabled:opacity-50 disabled:cursor-not-allowed text-white font-semibold rounded-xl shadow-soft transition-colors inline-flex items-center justify-center gap-2"
                >
                    <CheckCircle2 className="w-5 h-5" /> {t('builder.createFromDraft')}
                </button>
            )}

            <div className="flex items-end gap-2 mt-3">
                <label className={'px-3 py-3 bg-surface border border-surface-border hover:bg-surface-muted text-ink-soft hover:text-ink rounded-xl transition-colors flex items-center shrink-0 ' + (busy ? 'opacity-50 cursor-not-allowed' : 'cursor-pointer')} title={t('builder.attachTitle')}>
                    <Paperclip className="w-4 h-4" />
                    <input
                        type="file"
                        multiple
                        accept="image/*,.pdf,.doc,.docx,.txt,.md,.csv,.xlsx,.ppt,.pptx"
                        className="hidden"
                        disabled={busy}
                        onChange={e => {
                            addFiles(e.target.files);
                            e.target.value = '';
                        }}
                    />
                </label>
                <textarea
                    value={input}
                    onChange={e => setInput(e.target.value)}
                    onKeyDown={e => {
                        if (e.key === 'Enter' && !e.shiftKey) {
                            e.preventDefault();
                            send();
                        }
                    }}
                    placeholder={t('builder.inputPlaceholder')}
                    rows={1}
                    disabled={busy}
                    className="flex-1 px-4 py-3 bg-surface border border-surface-border rounded-xl text-sm focus:ring-2 focus:ring-brand-200 focus:border-brand-500 focus:outline-none placeholder:text-ink-faint resize-none disabled:opacity-60"
                />
                <button
                    onClick={send}
                    disabled={busy || (!input.trim() && attachments.every(a => announcedIds.includes(a.id)))}
                    className="px-4 py-3 bg-brand-500 hover:bg-brand-600 disabled:opacity-50 disabled:cursor-not-allowed text-white font-semibold rounded-xl shadow-soft transition-colors inline-flex items-center"
                >
                    <Send className="w-4 h-4" />
                </button>
            </div>
            <p className="text-[11px] text-ink-soft mt-2">
                {t.rich(INTEGRATIONS_ENABLED ? 'builder.hintIntegrations' : 'builder.hint', {
                    b: chunks => <span className="font-semibold">{chunks}</span>,
                })}
            </p>

            <div className="flex justify-between items-center border-t border-surface-border -mx-8 sm:-mx-10 px-8 sm:px-10 pt-6 mt-6">
                <button onClick={onBack} disabled={busy} className="text-sm font-medium text-ink-soft hover:text-ink inline-flex items-center gap-1 disabled:opacity-50">
                    <ArrowLeft className="w-4 h-4" /> {tc('actions.back')}
                </button>
            </div>
        </div>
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
    return (
        <div>
            <h2 className="text-xl font-bold text-ink tracking-tight mb-1">{t('picker.title')}</h2>
            <p className="text-sm text-ink-soft mb-6">{t('picker.subtitle')}</p>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 mb-8">
                {AGENT_TEMPLATES.map(tpl => (
                    <button
                        key={tpl.id}
                        onClick={() => onSelect(tpl.id)}
                        className={
                            'text-left p-4 rounded-xl border-2 transition-all ' +
                            (selectedId === tpl.id
                                ? 'border-brand-500 bg-brand-50'
                                : 'border-surface-border bg-surface hover:border-brand-300 hover:bg-surface-muted')
                        }
                    >
                        <div className="text-2xl mb-2">{tpl.emoji}</div>
                        <div className="text-sm font-semibold text-ink">{tpl.name}</div>
                        <div className="text-xs text-ink-soft mt-1 leading-relaxed">{tpl.description}</div>
                    </button>
                ))}
            </div>

            <Footer onBack={onBack} onNext={onNext} nextDisabled={!selectedId} />
        </div>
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
        <div>
            <h2 className="text-xl font-bold text-ink tracking-tight mb-1">
                {t('questions.title', { role: roleKey ? t(roleKey) : template.name.toLowerCase() })}
            </h2>
            <p className="text-sm text-ink-soft mb-6">
                {t('questions.subtitle')}
            </p>

            <div className="space-y-4 mb-8">
                {template.questions.map(q => {
                    const placeholder = q.placeholder;
                    return (
                        <div key={q.key}>
                            <label className="block text-sm font-medium text-ink mb-1.5">{q.label}</label>
                            {q.type === 'choice' ? (
                                <div className="flex flex-wrap gap-2">
                                    {q.choices?.map(c => (
                                        <button
                                            key={c}
                                            onClick={() => onChange(q.key, c)}
                                            className={
                                                'px-3 py-1.5 rounded-lg text-sm font-medium border transition-colors ' +
                                                ((answers[q.key] || '') === c
                                                    ? 'border-brand-500 bg-brand-50 text-brand-700'
                                                    : 'border-surface-border bg-surface text-ink-muted hover:bg-surface-muted')
                                            }
                                        >
                                            {choiceLabel(c)}
                                        </button>
                                    ))}
                                </div>
                            ) : q.type === 'textarea' ? (
                                <textarea
                                    rows={3}
                                    value={answers[q.key] || ''}
                                    onChange={e => onChange(q.key, e.target.value)}
                                    placeholder={placeholder}
                                    className="w-full px-3 py-2 bg-surface border border-surface-border rounded-lg text-sm focus:ring-2 focus:ring-brand-200 focus:border-brand-500 focus:outline-none placeholder:text-ink-faint resize-none"
                                />
                            ) : (
                                <input
                                    type="text"
                                    value={answers[q.key] || ''}
                                    onChange={e => onChange(q.key, e.target.value)}
                                    placeholder={placeholder}
                                    className="w-full px-3 py-2 bg-surface border border-surface-border rounded-lg text-sm focus:ring-2 focus:ring-brand-200 focus:border-brand-500 focus:outline-none placeholder:text-ink-faint"
                                />
                            )}
                            {q.helper && (
                                <p className="text-xs text-ink-soft mt-1">{q.helper}</p>
                            )}
                        </div>
                    );
                })}
            </div>

            <Footer onBack={onBack} onNext={onNext} saving={saving} nextLabel={t('questions.submit')} />
        </div>
    );
}

function ConnectWA({
    qr, connected, phone, onStart, onBack, onNext, onGoLiveDirect, testNumber, setTestNumber, fallbackNumber, setFallbackNumber,
}: {
    qr: string | null;
    connected: boolean;
    phone: string;
    onStart: () => void;
    onBack: () => void;
    onNext: () => void;
    onGoLiveDirect: () => void;
    testNumber: string;
    setTestNumber: (s: string) => void;
    fallbackNumber: string;
    setFallbackNumber: (s: string) => void;
}) {
    const t = useT('onboarding');
    const tc = useT('common');
    // Connected form takes priority — after a refresh we may know the channel is
    // connected before a QR has been (re)requested.
    if (connected) {
        return (
            <div>
                <div className="flex items-center gap-3 mb-4">
                    <div className="w-10 h-10 rounded-full bg-emerald-50 text-emerald-600 flex items-center justify-center ring-1 ring-emerald-200">
                        <CheckCircle2 className="w-5 h-5" />
                    </div>
                    <div>
                        <div className="text-sm font-semibold text-ink">{phone ? t('connect.connectedWithPhone', { phone }) : t('connect.connected')}</div>
                        <div className="text-xs text-ink-soft">{t('connect.syncing')}</div>
                    </div>
                </div>

                <h2 className="text-xl font-bold text-ink tracking-tight mb-2">{t('connect.testTitle')}</h2>
                <p className="text-sm text-ink-muted mb-4 leading-relaxed">
                    {t.rich('connect.testText', { strong: chunks => <strong>{chunks}</strong> })}
                </p>

                <input
                    type="text"
                    inputMode="tel"
                    value={testNumber}
                    onChange={e => setTestNumber(e.target.value)}
                    placeholder={t('connect.phonePlaceholder')}
                    className="w-full px-4 py-3 bg-surface border border-surface-border rounded-xl text-base focus:ring-2 focus:ring-brand-200 focus:border-brand-500 focus:outline-none placeholder:text-ink-faint"
                />

                <div className="mt-5">
                    <label className="block text-sm font-semibold text-ink mb-1.5">
                        {t('connect.fallbackLabel')} <span className="text-red-500">*</span>
                    </label>
                    <p className="text-xs text-ink-soft mb-2 leading-relaxed">
                        {t('connect.fallbackHelp')}
                    </p>
                    <input
                        type="text"
                        inputMode="tel"
                        value={fallbackNumber}
                        onChange={e => setFallbackNumber(e.target.value)}
                        placeholder={t('connect.phonePlaceholder')}
                        className={
                            'w-full px-4 py-3 bg-surface border rounded-xl text-base focus:ring-2 focus:ring-brand-200 focus:border-brand-500 focus:outline-none placeholder:text-ink-faint ' +
                            (fallbackNumber.trim() ? 'border-surface-border' : 'border-red-300')
                        }
                    />
                </div>

                <div className="mt-6">
                    <Footer onBack={onBack} onNext={onNext} nextDisabled={!testNumber.trim() || !fallbackNumber.trim()} nextLabel={t('connect.continueToTest')} />
                </div>
                <div className="text-center mt-4">
                    <button
                        onClick={onGoLiveDirect}
                        className="text-sm font-medium text-ink-soft hover:text-ink underline underline-offset-2"
                    >
                        {t('connect.goLiveNow')}
                    </button>
                </div>
            </div>
        );
    }

    if (!qr) {
        return (
            <div className="text-center">
                <div className="w-12 h-12 rounded-xl bg-wa/10 text-wa mx-auto mb-4 flex items-center justify-center ring-1 ring-wa/20">
                    <Phone className="w-6 h-6" />
                </div>
                <h2 className="text-xl font-bold text-ink tracking-tight mb-2">{t('connect.title')}</h2>
                <p className="text-sm text-ink-muted mb-6 max-w-md mx-auto leading-relaxed">
                    {t.rich('connect.intro', { b: chunks => <span className="font-semibold">{chunks}</span> })}
                </p>
                <div className="bg-amber-50 border border-amber-200 rounded-xl p-4 text-left mb-6 text-sm text-amber-800">
                    <div className="flex gap-2">
                        <ShieldCheck className="w-5 h-5 flex-shrink-0 mt-0.5 text-amber-600" />
                        <div>
                            <div className="font-semibold mb-1">{t('connect.safeTitle')}</div>
                            <div className="text-amber-700">{t.rich('connect.safeText', { strong: chunks => <strong>{chunks}</strong> })}</div>
                        </div>
                    </div>
                </div>
                <button
                    onClick={onStart}
                    className="px-6 py-3 bg-wa hover:bg-[#128C7E] text-white font-semibold rounded-xl shadow-soft transition-colors inline-flex items-center gap-2"
                >
                    <QrCode className="w-4 h-4" />
                    {t('connect.showQr')}
                </button>
                <div className="mt-6">
                    <button onClick={onBack} className="text-sm text-ink-soft hover:text-ink inline-flex items-center gap-1">
                        <ArrowLeft className="w-4 h-4" /> {tc('actions.back')}
                    </button>
                </div>
            </div>
        );
    }

    // Not connected yet and a QR is available → show the scan screen.
    return (
        <div className="text-center">
            <h2 className="text-xl font-bold text-ink tracking-tight mb-2">{t('connect.scanTitle')}</h2>
            <p className="text-sm text-ink-muted mb-6">
                {t('connect.scanSteps')}
            </p>
            <div className="bg-white p-4 rounded-2xl mx-auto w-56 h-56 ring-2 ring-wa/20 flex items-center justify-center mb-4">
                <img src={qr} alt={t('connect.qrAlt')} className="w-full h-full object-contain" />
            </div>
            <div className="inline-flex items-center gap-2 text-sm text-ink-soft">
                <Loader2 className="w-4 h-4 animate-spin" />
                {t('connect.waiting')}
            </div>
            <div className="mt-6">
                <button onClick={onBack} className="text-sm text-ink-soft hover:text-ink inline-flex items-center gap-1">
                    <ArrowLeft className="w-4 h-4" /> {tc('actions.back')}
                </button>
            </div>
        </div>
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
        <div>
            <h2 className="text-xl font-bold text-ink tracking-tight mb-1">{t('test.title')}</h2>
            <p className="text-sm text-ink-muted mb-6 leading-relaxed">
                {phone
                    ? t.rich('test.instructionsWithPhone', { from: testNumber, to: phone, b: bold })
                    : t.rich('test.instructions', { from: testNumber, b: bold })}
            </p>

            {!detected ? (
                <div className="border-2 border-dashed border-surface-border rounded-xl p-8 text-center">
                    <Loader2 className="w-8 h-8 text-brand-500 animate-spin mx-auto mb-3" />
                    <div className="text-sm font-semibold text-ink mb-1">{t('test.waitingTitle')}</div>
                    <div className="text-xs text-ink-soft">{t('test.waitingText')}</div>
                </div>
            ) : (
                <div className="border border-emerald-200 bg-emerald-50 rounded-xl p-6 text-center">
                    <CheckCircle2 className="w-10 h-10 text-emerald-600 mx-auto mb-2" />
                    <div className="text-base font-semibold text-emerald-800 mb-1">{t('test.success')}</div>
                    {lastMessage && (
                        <div className="text-xs text-emerald-700 italic">"{lastMessage.slice(0, 120)}{lastMessage.length > 120 ? '…' : ''}"</div>
                    )}
                    <div className="text-xs text-emerald-700 mt-2">{t('test.successText')}</div>
                </div>
            )}

            <div className="mt-6 flex justify-end">
                <button
                    onClick={onContinue}
                    className="px-5 py-2.5 bg-brand-500 hover:bg-brand-600 text-white font-semibold rounded-xl shadow-soft transition-colors inline-flex items-center gap-2"
                >
                    {detected ? t('test.continue') : t('test.skip')}
                    <ArrowRight className="w-4 h-4" />
                </button>
            </div>
        </div>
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
        <div className="text-center">
            <div className="w-14 h-14 rounded-2xl bg-emerald-50 text-emerald-600 mx-auto mb-4 flex items-center justify-center ring-1 ring-emerald-200">
                <CheckCircle2 className="w-7 h-7" />
            </div>
            <h2 className="text-xl font-bold text-ink tracking-tight mb-2">{t('done.title')}</h2>
            <p className="text-sm text-ink-muted mb-8 max-w-md mx-auto leading-relaxed">
                {t.rich('done.text', { strong: chunks => <strong>{chunks}</strong> })}
            </p>

            <div className="bg-amber-50 border border-amber-200 rounded-xl p-4 text-left mb-6 text-sm text-amber-800 max-w-md mx-auto">
                <div className="flex gap-2">
                    <AlertTriangle className="w-5 h-5 flex-shrink-0 mt-0.5 text-amber-600" />
                    <div>
                        <div className="font-semibold mb-1">{t('done.warningTitle')}</div>
                        <div className="text-amber-700">{t('done.warningText')}</div>
                    </div>
                </div>
            </div>

            <div className="flex flex-col sm:flex-row gap-3 justify-center">
                <button
                    onClick={onStayInTest}
                    className="px-5 py-2.5 bg-surface border border-surface-border hover:bg-surface-muted text-ink font-semibold rounded-xl transition-colors"
                >
                    {t('done.stayInTest')}
                </button>
                <button
                    onClick={onGoLive}
                    className="px-5 py-2.5 bg-brand-500 hover:bg-brand-600 text-white font-semibold rounded-xl shadow-soft transition-colors inline-flex items-center justify-center gap-2"
                >
                    {t('done.goLive')}
                    <ArrowRight className="w-4 h-4" />
                </button>
            </div>
        </div>
    );
}

function Footer({
    onBack, onNext, nextDisabled, nextLabel, saving = false,
}: {
    onBack?: () => void;
    onNext: () => void;
    nextDisabled?: boolean;
    nextLabel?: string;
    saving?: boolean;
}) {
    const tc = useT('common');
    return (
        <div className="flex justify-between items-center border-t border-surface-border -mx-8 sm:-mx-10 px-8 sm:px-10 pt-6">
            {onBack ? (
                <button
                    onClick={onBack}
                    className="text-sm font-medium text-ink-soft hover:text-ink inline-flex items-center gap-1"
                >
                    <ArrowLeft className="w-4 h-4" /> {tc('actions.back')}
                </button>
            ) : <span />}
            <button
                onClick={onNext}
                disabled={nextDisabled || saving}
                className="px-5 py-2.5 bg-brand-500 hover:bg-brand-600 disabled:opacity-50 disabled:cursor-not-allowed text-white font-semibold rounded-xl shadow-soft transition-colors inline-flex items-center gap-2"
            >
                {saving ? <Loader2 className="w-4 h-4 animate-spin" /> : null}
                {nextLabel ?? tc('actions.continue')}
                {!saving && <ArrowRight className="w-4 h-4" />}
            </button>
        </div>
    );
}

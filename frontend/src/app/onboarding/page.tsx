'use client';

import { useEffect, useRef, useState } from 'react';
import { useRouter } from 'next/navigation';
import {
    Sparkles, ArrowRight, ArrowLeft, QrCode, Phone, MessageSquare, Bot,
    CheckCircle2, Loader2, ShieldCheck, AlertTriangle,
} from 'lucide-react';
import api from '@/lib/api';
import ThemeToggle from '@/components/ThemeToggle';
import { toast, confirmDialog } from '@/lib/toast';
import {
    AGENT_TEMPLATES, getTemplate, defaultAgentName,
    type AgentTemplate,
} from '@/lib/agentTemplates';

type Step = 'welcome' | 'template' | 'questions' | 'connect' | 'test' | 'done';

const STEP_ORDER: Step[] = ['welcome', 'template', 'questions', 'connect', 'test', 'done'];

function normalizePhone(s: string): string {
    return s.replace(/\D/g, '');
}

export default function Onboarding() {
    const router = useRouter();
    const [step, setStep] = useState<Step>('welcome');

    // Template state
    const [templateId, setTemplateId] = useState<string | null>(null);
    const [answers, setAnswers] = useState<Record<string, string>>({});
    const [savingAgent, setSavingAgent] = useState(false);
    const [agentId, setAgentId] = useState<string | null>(null);

    // WhatsApp connection state
    const [qrLink, setQrLink] = useState<string | null>(null);
    const [deviceId, setDeviceId] = useState<string | null>(null);
    const [channelId, setChannelId] = useState<string | null>(null);
    const [waConnected, setWaConnected] = useState(false);
    const [waPhone, setWaPhone] = useState<string>('');
    const statusPollRef = useRef<ReturnType<typeof setInterval> | null>(null);

    // Test step state
    const [testNumber, setTestNumber] = useState('');
    const [testDetected, setTestDetected] = useState(false);
    const [testMessage, setTestMessage] = useState<string>('');
    const testPollRef = useRef<ReturnType<typeof setInterval> | null>(null);

    const template = getTemplate(templateId);

    const goNext = () => {
        const idx = STEP_ORDER.indexOf(step);
        if (idx < STEP_ORDER.length - 1) setStep(STEP_ORDER[idx + 1]);
    };
    const goBack = () => {
        const idx = STEP_ORDER.indexOf(step);
        if (idx > 0) setStep(STEP_ORDER[idx - 1]);
    };

    // ───── Step 3 → create agent and advance ─────
    const handleCreateAgent = async () => {
        if (!template) return;
        setSavingAgent(true);
        try {
            const name = defaultAgentName(template, answers);
            const systemPrompt = template.systemPrompt(answers);
            const res = await api.post('/agents/', {
                name,
                description: template.description,
                system_prompt: systemPrompt,
                knowledge_base: '',
                status: true,
            });
            setAgentId(res.data.id);
            toast.success('Agent created.');
            setStep('connect');
        } catch (err) {
            toast.error('Failed to create agent. You can edit it later.');
        } finally {
            setSavingAgent(false);
        }
    };

    // ───── Step 4 → request a QR and poll connection ─────
    const startWaConnect = async () => {
        try {
            const res = await api.get('/channels/whatsapp/qr?channel_name=' + encodeURIComponent('My WhatsApp'));
            setQrLink(res.data.qr);
            setDeviceId(res.data.device_id);
        } catch (err) {
            toast.error('Could not get a QR code. Backend might be down.');
        }
    };

    useEffect(() => {
        if (step !== 'connect' || !deviceId || waConnected) return;
        statusPollRef.current = setInterval(async () => {
            try {
                const res = await api.get(`/channels/whatsapp/status?device_id=${deviceId}`);
                if (res.data.connected) {
                    setWaConnected(true);
                    setWaPhone(res.data.phone || '');
                }
            } catch { /* keep polling */ }
        }, 3000);
        return () => {
            if (statusPollRef.current) clearInterval(statusPollRef.current);
        };
    }, [step, deviceId, waConnected]);

    // After WA connects we need the channel id to wire the agent + test_mode config.
    const linkAgentAndEnableTestMode = async (testPhone: string): Promise<boolean> => {
        try {
            // Find the channel for this device
            const tenants = await api.get('/tenants/');
            const channels: any[] = tenants.data || [];
            const channel = channels.find(c => c.device_id === deviceId);
            if (!channel) {
                toast.error('Channel not found yet — give it a moment and retry.');
                return false;
            }
            setChannelId(channel.id);

            await Promise.all([
                agentId ? api.put(`/tenants/channels/${channel.id}/agent`, { ai_agent_id: agentId }) : Promise.resolve(),
                api.put(`/tenants/channels/${channel.id}/config`, {
                    test_mode: true,
                    allowed_numbers: [testPhone],
                }),
            ]);
            return true;
        } catch (err) {
            toast.error('Failed to enable test mode. Try again.');
            return false;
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
                if (match) {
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
        const cleaned = normalizePhone(testNumber);
        if (!cleaned || cleaned.length < 7) {
            toast.error('Enter a valid phone number with country code.');
            return;
        }
        const ok = await linkAgentAndEnableTestMode(cleaned);
        if (ok) {
            setTestNumber(cleaned);
            setStep('test');
        }
    };

    const handleGoLive = async () => {
        const ok = await confirmDialog({
            title: 'Go live?',
            message: 'Your AI will start replying to ALL incoming messages on this WhatsApp number. You can switch back to test mode any time from channel settings.',
            confirmLabel: 'Go live',
        });
        if (!ok) return;
        if (channelId) {
            try {
                await api.put(`/tenants/channels/${channelId}/config`, { test_mode: false });
                toast.success("You're live! 🎉");
            } catch {
                toast.error('Failed to go live. You can toggle test mode later.');
                return;
            }
        }
        router.push('/inbox');
    };

    const handleStayInTest = () => {
        toast.info('Staying in test mode. You can flip to live later from channel settings.');
        router.push('/inbox');
    };

    const handleSkip = () => router.push('/inbox');

    return (
        <div className="min-h-screen bg-surface-muted relative">
            {/* Top bar */}
            <div className="absolute top-4 left-4 right-4 flex items-center justify-between z-10">
                <div className="flex items-center gap-2">
                    <div className="w-8 h-8 rounded-lg bg-brand-500 flex items-center justify-center">
                        <span className="text-xs font-bold text-white">SC</span>
                    </div>
                    <span className="text-sm font-semibold text-ink">WHY</span>
                </div>
                <div className="flex items-center gap-2">
                    <button
                        onClick={handleSkip}
                        className="text-xs font-medium text-ink-soft hover:text-ink px-3 py-1.5 rounded-lg hover:bg-surface transition-colors"
                    >
                        Skip onboarding
                    </button>
                    <ThemeToggle />
                </div>
            </div>

            <div className="max-w-2xl mx-auto pt-24 pb-16 px-4">
                <ProgressBar step={step} />

                <div className="mt-8 bg-surface rounded-2xl shadow-soft border border-surface-border p-8 sm:p-10">
                    {step === 'welcome' && <Welcome onNext={goNext} />}

                    {step === 'template' && (
                        <TemplatePicker
                            selectedId={templateId}
                            onSelect={id => setTemplateId(id)}
                            onBack={goBack}
                            onNext={() => {
                                if (!templateId) {
                                    toast.info('Pick one to continue.');
                                    return;
                                }
                                goNext();
                            }}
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
                            testNumber={testNumber}
                            setTestNumber={setTestNumber}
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
    const idx = STEP_ORDER.indexOf(step);
    const pct = ((idx) / (STEP_ORDER.length - 1)) * 100;
    return (
        <div className="space-y-2">
            <div className="flex items-center justify-between text-xs font-medium text-ink-soft">
                <span>Step {idx + 1} of {STEP_ORDER.length}</span>
                <span>{Math.round(pct)}% complete</span>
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
    return (
        <div className="text-center">
            <div className="w-14 h-14 rounded-2xl bg-brand-500 mx-auto mb-5 flex items-center justify-center shadow-soft">
                <Sparkles className="w-7 h-7 text-white" />
            </div>
            <h1 className="text-2xl font-bold text-ink mb-2 tracking-tight">Welcome to WHY</h1>
            <p className="text-ink-muted leading-relaxed mb-8">
                Set up an AI that replies to your customers on WhatsApp. Takes about 5 minutes — no code, no jargon.
            </p>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 mb-8 text-left">
                <div className="p-4 rounded-xl bg-surface-muted border border-surface-border">
                    <Bot className="w-5 h-5 text-brand-600 mb-2" />
                    <div className="text-sm font-semibold text-ink">Pick a role</div>
                    <div className="text-xs text-ink-soft mt-0.5">Support, sales, or receptionist.</div>
                </div>
                <div className="p-4 rounded-xl bg-surface-muted border border-surface-border">
                    <Phone className="w-5 h-5 text-brand-600 mb-2" />
                    <div className="text-sm font-semibold text-ink">Connect WhatsApp</div>
                    <div className="text-xs text-ink-soft mt-0.5">Scan a QR — same as Web.</div>
                </div>
                <div className="p-4 rounded-xl bg-surface-muted border border-surface-border">
                    <MessageSquare className="w-5 h-5 text-brand-600 mb-2" />
                    <div className="text-sm font-semibold text-ink">Test it live</div>
                    <div className="text-xs text-ink-soft mt-0.5">See a real reply in seconds.</div>
                </div>
            </div>

            <button
                onClick={onNext}
                className="px-6 py-3 bg-brand-500 hover:bg-brand-600 text-white font-semibold rounded-xl shadow-soft transition-colors inline-flex items-center gap-2"
            >
                Let's go
                <ArrowRight className="w-4 h-4" />
            </button>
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
    return (
        <div>
            <h2 className="text-xl font-bold text-ink tracking-tight mb-1">What is your AI for?</h2>
            <p className="text-sm text-ink-soft mb-6">Pick the role that fits — you can always tweak it later.</p>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 mb-8">
                {AGENT_TEMPLATES.map(t => (
                    <button
                        key={t.id}
                        onClick={() => onSelect(t.id)}
                        className={
                            'text-left p-4 rounded-xl border-2 transition-all ' +
                            (selectedId === t.id
                                ? 'border-brand-500 bg-brand-50'
                                : 'border-surface-border bg-surface hover:border-brand-300 hover:bg-surface-muted')
                        }
                    >
                        <div className="text-2xl mb-2">{t.emoji}</div>
                        <div className="text-sm font-semibold text-ink">{t.name}</div>
                        <div className="text-xs text-ink-soft mt-1 leading-relaxed">{t.description}</div>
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
    return (
        <div>
            <h2 className="text-xl font-bold text-ink tracking-tight mb-1">
                Tell us a bit about your {template.name.toLowerCase()}
            </h2>
            <p className="text-sm text-ink-soft mb-6">
                Plain English is fine. The AI uses these answers to talk like you.
            </p>

            <div className="space-y-4 mb-8">
                {template.questions.map(q => (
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
                                        {c}
                                    </button>
                                ))}
                            </div>
                        ) : q.type === 'textarea' ? (
                            <textarea
                                rows={3}
                                value={answers[q.key] || ''}
                                onChange={e => onChange(q.key, e.target.value)}
                                placeholder={q.placeholder}
                                className="w-full px-3 py-2 bg-surface border border-surface-border rounded-lg text-sm focus:ring-2 focus:ring-brand-200 focus:border-brand-500 focus:outline-none placeholder:text-ink-faint resize-none"
                            />
                        ) : (
                            <input
                                type="text"
                                value={answers[q.key] || ''}
                                onChange={e => onChange(q.key, e.target.value)}
                                placeholder={q.placeholder}
                                className="w-full px-3 py-2 bg-surface border border-surface-border rounded-lg text-sm focus:ring-2 focus:ring-brand-200 focus:border-brand-500 focus:outline-none placeholder:text-ink-faint"
                            />
                        )}
                        {q.helper && (
                            <p className="text-xs text-ink-soft mt-1">{q.helper}</p>
                        )}
                    </div>
                ))}
            </div>

            <Footer onBack={onBack} onNext={onNext} saving={saving} nextLabel="Create my AI" />
        </div>
    );
}

function ConnectWA({
    qr, connected, phone, onStart, onBack, onNext, testNumber, setTestNumber,
}: {
    qr: string | null;
    connected: boolean;
    phone: string;
    onStart: () => void;
    onBack: () => void;
    onNext: () => void;
    testNumber: string;
    setTestNumber: (s: string) => void;
}) {
    if (!qr) {
        return (
            <div className="text-center">
                <div className="w-12 h-12 rounded-xl bg-wa/10 text-wa mx-auto mb-4 flex items-center justify-center ring-1 ring-wa/20">
                    <Phone className="w-6 h-6" />
                </div>
                <h2 className="text-xl font-bold text-ink tracking-tight mb-2">Connect your WhatsApp</h2>
                <p className="text-sm text-ink-muted mb-6 max-w-md mx-auto leading-relaxed">
                    We'll show a QR code — scan it from <span className="font-semibold">WhatsApp → Settings → Linked Devices</span> on the phone you want to use.
                </p>
                <div className="bg-amber-50 border border-amber-200 rounded-xl p-4 text-left mb-6 text-sm text-amber-800">
                    <div className="flex gap-2">
                        <ShieldCheck className="w-5 h-5 flex-shrink-0 mt-0.5 text-amber-600" />
                        <div>
                            <div className="font-semibold mb-1">Don't worry — we won't spam your contacts</div>
                            <div className="text-amber-700">After connecting, your AI starts in <strong>test mode</strong>. It only replies to a number you choose, so you can try it safely. You go live when you're ready.</div>
                        </div>
                    </div>
                </div>
                <button
                    onClick={onStart}
                    className="px-6 py-3 bg-wa hover:bg-[#128C7E] text-white font-semibold rounded-xl shadow-soft transition-colors inline-flex items-center gap-2"
                >
                    <QrCode className="w-4 h-4" />
                    Show QR code
                </button>
                <div className="mt-6">
                    <button onClick={onBack} className="text-sm text-ink-soft hover:text-ink inline-flex items-center gap-1">
                        <ArrowLeft className="w-4 h-4" /> Back
                    </button>
                </div>
            </div>
        );
    }

    if (!connected) {
        return (
            <div className="text-center">
                <h2 className="text-xl font-bold text-ink tracking-tight mb-2">Scan with WhatsApp</h2>
                <p className="text-sm text-ink-muted mb-6">
                    Open WhatsApp → Settings → Linked Devices → Link a device
                </p>
                <div className="bg-white p-4 rounded-2xl mx-auto w-56 h-56 ring-2 ring-wa/20 flex items-center justify-center mb-4">
                    <img src={qr} alt="QR code" className="w-full h-full object-contain" />
                </div>
                <div className="inline-flex items-center gap-2 text-sm text-ink-soft">
                    <Loader2 className="w-4 h-4 animate-spin" />
                    Waiting for you to scan...
                </div>
                <div className="mt-6">
                    <button onClick={onBack} className="text-sm text-ink-soft hover:text-ink inline-flex items-center gap-1">
                        <ArrowLeft className="w-4 h-4" /> Back
                    </button>
                </div>
            </div>
        );
    }

    // Connected — ask for the test number
    return (
        <div>
            <div className="flex items-center gap-3 mb-4">
                <div className="w-10 h-10 rounded-full bg-emerald-50 text-emerald-600 flex items-center justify-center ring-1 ring-emerald-200">
                    <CheckCircle2 className="w-5 h-5" />
                </div>
                <div>
                    <div className="text-sm font-semibold text-ink">WhatsApp connected{phone ? ` (${phone})` : ''}</div>
                    <div className="text-xs text-ink-soft">Loading your past chats in the background — this can take a few minutes.</div>
                </div>
            </div>

            <h2 className="text-xl font-bold text-ink tracking-tight mb-2">Pick a number to test with</h2>
            <p className="text-sm text-ink-muted mb-4 leading-relaxed">
                Enter a phone number you can message <strong>from another phone</strong>. Your AI will only reply to this number until you go live.
            </p>

            <input
                type="text"
                inputMode="tel"
                value={testNumber}
                onChange={e => setTestNumber(e.target.value)}
                placeholder="e.g. 6281234567890 (with country code)"
                className="w-full px-4 py-3 bg-surface border border-surface-border rounded-xl text-base focus:ring-2 focus:ring-brand-200 focus:border-brand-500 focus:outline-none placeholder:text-ink-faint"
            />
            <p className="text-xs text-ink-soft mt-1.5">Use digits only, including the country code. No + sign needed.</p>

            <div className="mt-6">
                <Footer onBack={onBack} onNext={onNext} nextDisabled={!testNumber.trim()} nextLabel="Continue to test" />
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
    return (
        <div>
            <h2 className="text-xl font-bold text-ink tracking-tight mb-1">Try it out</h2>
            <p className="text-sm text-ink-muted mb-6 leading-relaxed">
                From <span className="font-semibold text-ink">+{testNumber}</span>, send a WhatsApp message
                {phone ? <> to <span className="font-semibold text-ink">+{phone}</span></> : ' to your business number'}.
                Your AI should reply within a few seconds.
            </p>

            {!detected ? (
                <div className="border-2 border-dashed border-surface-border rounded-xl p-8 text-center">
                    <Loader2 className="w-8 h-8 text-brand-500 animate-spin mx-auto mb-3" />
                    <div className="text-sm font-semibold text-ink mb-1">Waiting for your test message...</div>
                    <div className="text-xs text-ink-soft">Open WhatsApp on the test phone and send any message.</div>
                </div>
            ) : (
                <div className="border border-emerald-200 bg-emerald-50 rounded-xl p-6 text-center">
                    <CheckCircle2 className="w-10 h-10 text-emerald-600 mx-auto mb-2" />
                    <div className="text-base font-semibold text-emerald-800 mb-1">It works! 🎉</div>
                    {lastMessage && (
                        <div className="text-xs text-emerald-700 italic">"{lastMessage.slice(0, 120)}{lastMessage.length > 120 ? '…' : ''}"</div>
                    )}
                    <div className="text-xs text-emerald-700 mt-2">The AI received your message and is generating a reply.</div>
                </div>
            )}

            <div className="mt-6 flex justify-end">
                <button
                    onClick={onContinue}
                    className="px-5 py-2.5 bg-brand-500 hover:bg-brand-600 text-white font-semibold rounded-xl shadow-soft transition-colors inline-flex items-center gap-2"
                >
                    {detected ? "Looks good, continue" : "Skip test"}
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
    return (
        <div className="text-center">
            <div className="w-14 h-14 rounded-2xl bg-emerald-50 text-emerald-600 mx-auto mb-4 flex items-center justify-center ring-1 ring-emerald-200">
                <CheckCircle2 className="w-7 h-7" />
            </div>
            <h2 className="text-xl font-bold text-ink tracking-tight mb-2">You're set up!</h2>
            <p className="text-sm text-ink-muted mb-8 max-w-md mx-auto leading-relaxed">
                Your AI is ready. Right now it's in <strong>test mode</strong> — it only replies to the number you tested with. Flip to live whenever you're ready for real customers.
            </p>

            <div className="bg-amber-50 border border-amber-200 rounded-xl p-4 text-left mb-6 text-sm text-amber-800 max-w-md mx-auto">
                <div className="flex gap-2">
                    <AlertTriangle className="w-5 h-5 flex-shrink-0 mt-0.5 text-amber-600" />
                    <div>
                        <div className="font-semibold mb-1">Going live means everyone</div>
                        <div className="text-amber-700">Once live, the AI replies to every new message — including friends and group chats. You can exclude specific contacts from inbox settings.</div>
                    </div>
                </div>
            </div>

            <div className="flex flex-col sm:flex-row gap-3 justify-center">
                <button
                    onClick={onStayInTest}
                    className="px-5 py-2.5 bg-surface border border-surface-border hover:bg-surface-muted text-ink font-semibold rounded-xl transition-colors"
                >
                    Stay in test mode
                </button>
                <button
                    onClick={onGoLive}
                    className="px-5 py-2.5 bg-brand-500 hover:bg-brand-600 text-white font-semibold rounded-xl shadow-soft transition-colors inline-flex items-center justify-center gap-2"
                >
                    Go live
                    <ArrowRight className="w-4 h-4" />
                </button>
            </div>
        </div>
    );
}

function Footer({
    onBack, onNext, nextDisabled, nextLabel = 'Continue', saving = false,
}: {
    onBack?: () => void;
    onNext: () => void;
    nextDisabled?: boolean;
    nextLabel?: string;
    saving?: boolean;
}) {
    return (
        <div className="flex justify-between items-center border-t border-surface-border -mx-8 sm:-mx-10 px-8 sm:px-10 pt-6">
            {onBack ? (
                <button
                    onClick={onBack}
                    className="text-sm font-medium text-ink-soft hover:text-ink inline-flex items-center gap-1"
                >
                    <ArrowLeft className="w-4 h-4" /> Back
                </button>
            ) : <span />}
            <button
                onClick={onNext}
                disabled={nextDisabled || saving}
                className="px-5 py-2.5 bg-brand-500 hover:bg-brand-600 disabled:opacity-50 disabled:cursor-not-allowed text-white font-semibold rounded-xl shadow-soft transition-colors inline-flex items-center gap-2"
            >
                {saving ? <Loader2 className="w-4 h-4 animate-spin" /> : null}
                {nextLabel}
                {!saving && <ArrowRight className="w-4 h-4" />}
            </button>
        </div>
    );
}

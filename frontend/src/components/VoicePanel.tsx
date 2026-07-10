'use client';

// VoicePanel — the "Voice" section on the agent edit page.
//
// Two-phase upload:
//   1. User picks a .txt WhatsApp export.
//   2. Frontend POSTs it with no self_sender → backend returns the list of
//      sender names in the export.
//   3. User picks their own name.
//   4. Frontend POSTs again with self_sender → backend samples 25 pairs and
//      stores them on the agent.
//
// The pairs themselves are never surfaced (black-box). The panel only shows
// "voice loaded" state and lets the user remove it.

import { useCallback, useEffect, useState } from 'react';
import { Mic, Upload, X, CheckCircle2, AlertTriangle, Loader2, Info } from 'lucide-react';
import api from '@/lib/api';
import { toast, confirmDialog } from '@/lib/toast';

type Sender = { name: string; count: number };

type Phase1 = {
    phase: 'select_sender';
    senders: Sender[];
    total_messages: number;
};

type Phase2 = {
    phase: 'saved';
    stored: number;
    pairs_found: number;
    self_messages: number;
    low_data: boolean;
};

interface Props {
    /** Non-null when editing an existing agent; null when creating (panel disabled). */
    agentId: string | null;
}

export default function VoicePanel({ agentId }: Props) {
    const [hasVoice, setHasVoice] = useState(false);
    const [voiceCount, setVoiceCount] = useState(0);
    const [file, setFile] = useState<File | null>(null);
    const [phase1, setPhase1] = useState<Phase1 | null>(null);
    const [selectedSender, setSelectedSender] = useState<string>('');
    const [uploading, setUploading] = useState(false);
    const [saving, setSaving] = useState(false);
    const [lowDataBanner, setLowDataBanner] = useState<null | number>(null);

    const refresh = useCallback(async () => {
        if (!agentId) return;
        try {
            const res = await api.get(`/agents/${agentId}/voice`);
            setHasVoice(!!res.data.has_voice);
            setVoiceCount(res.data.count || 0);
        } catch { /* ignore — treat as no voice */ }
    }, [agentId]);

    useEffect(() => { refresh(); }, [refresh]);

    const parseSenders = async () => {
        if (!agentId || !file) return;
        setUploading(true);
        try {
            const fd = new FormData();
            fd.append('file', file);
            const res = await api.post<Phase1 | Phase2>(`/agents/${agentId}/voice/import`, fd, {
                headers: { 'Content-Type': 'multipart/form-data' },
            });
            if (res.data.phase === 'select_sender') {
                setPhase1(res.data);
                // Pre-select the sender with the most messages — usually the operator.
                setSelectedSender(res.data.senders[0]?.name || '');
            }
        } catch (err: any) {
            toast.error(err.response?.data?.error || 'Could not parse the export');
        } finally {
            setUploading(false);
        }
    };

    const saveVoice = async () => {
        if (!agentId || !file || !selectedSender) return;
        setSaving(true);
        try {
            const fd = new FormData();
            fd.append('file', file);
            fd.append('self_sender', selectedSender);
            const res = await api.post<Phase2>(`/agents/${agentId}/voice/import`, fd, {
                headers: { 'Content-Type': 'multipart/form-data' },
            });
            toast.success(`Voice loaded (${res.data.stored} examples)`);
            if (res.data.low_data) {
                setLowDataBanner(res.data.self_messages);
            } else {
                setLowDataBanner(null);
            }
            setFile(null);
            setPhase1(null);
            setSelectedSender('');
            refresh();
        } catch (err: any) {
            toast.error(err.response?.data?.error || 'Could not save the voice');
        } finally {
            setSaving(false);
        }
    };

    const removeVoice = async () => {
        if (!agentId) return;
        const ok = await confirmDialog({
            title: 'Remove voice?',
            message: 'The agent will go back to its default tone. You can import a new voice any time.',
            confirmLabel: 'Remove voice',
            danger: true,
        });
        if (!ok) return;
        try {
            await api.delete(`/agents/${agentId}/voice`);
            toast.success('Voice removed');
            setLowDataBanner(null);
            refresh();
        } catch {
            toast.error('Could not remove voice');
        }
    };

    // ─── Renders ────────────────────────────────────────────────────────────

    if (!agentId) {
        // Editor open for a NEW agent that hasn't been created yet — we need
        // an agent id to attach the voice to, so gate it politely.
        return (
            <div className="bg-surface border border-surface-border rounded-3xl shadow-soft p-8">
                <div className="border-b border-surface-border pb-4 mb-6 flex items-center gap-3">
                    <Mic className="w-5 h-5 text-brand-600" />
                    <h2 className="text-xl font-bold text-ink">Voice (train from your WhatsApp)</h2>
                </div>
                <p className="text-sm text-ink-soft">Save the agent first — then come back to import your WhatsApp chat and teach it your voice.</p>
            </div>
        );
    }

    return (
        <div className="bg-surface border border-surface-border rounded-3xl shadow-soft p-8 space-y-6">
            <div className="border-b border-surface-border pb-4 flex justify-between items-center">
                <div className="flex items-center gap-3">
                    <Mic className="w-5 h-5 text-brand-600" />
                    <h2 className="text-xl font-bold text-ink">Voice</h2>
                </div>
                {hasVoice && (
                    <span className="flex items-center gap-1.5 text-[10px] font-bold text-emerald-700 bg-emerald-50 border border-emerald-200 px-2.5 py-1 rounded-lg uppercase tracking-widest">
                        <CheckCircle2 className="w-3 h-3" /> Voice loaded
                    </span>
                )}
            </div>

            {/* Explainer */}
            <div className="bg-brand-500/5 border border-brand-500/20 rounded-2xl p-4 text-sm text-ink leading-relaxed">
                <div className="flex items-start gap-3">
                    <Info className="w-4 h-4 text-brand-600 mt-0.5 shrink-0" />
                    <div>
                        <p className="font-semibold mb-1">Teach the agent to reply in your voice</p>
                        <p className="text-ink-soft text-xs leading-relaxed">
                            Upload a WhatsApp chat export (.txt). The agent will pick up your tone, greetings, and message style.
                            It will still only use facts from the Knowledge Base above — never invent numbers or prices, even
                            when speaking in your voice.
                        </p>
                        <details className="mt-2 text-xs text-brand-700">
                            <summary className="cursor-pointer font-semibold">How to export a WhatsApp chat</summary>
                            <ol className="mt-2 pl-4 list-decimal space-y-1 text-ink-soft">
                                <li>Open the chat in WhatsApp on your phone.</li>
                                <li>Tap the contact/group name → <b>Export chat</b> → <b>Without Media</b>.</li>
                                <li>Save the <code>.txt</code> and upload it here.</li>
                            </ol>
                            <p className="mt-2 text-[11px] text-ink-soft italic">
                                The other person&apos;s messages will be stored so the AI learns what you reply to. Only import your own chats.
                            </p>
                        </details>
                    </div>
                </div>
            </div>

            {/* Low-data warning */}
            {lowDataBanner !== null && (
                <div className="flex items-start gap-3 p-4 bg-amber-50 border border-amber-200 rounded-xl">
                    <AlertTriangle className="w-4 h-4 text-amber-600 mt-0.5 shrink-0" />
                    <div className="text-sm text-amber-900">
                        <p className="font-semibold">Only {lowDataBanner} messages from you were found.</p>
                        <p className="text-xs mt-0.5">The voice may not feel accurate. Try a longer chat for better results.</p>
                    </div>
                </div>
            )}

            {/* Already-loaded state */}
            {hasVoice && !phase1 && !file && (
                <div className="flex items-center justify-between">
                    <p className="text-sm text-ink-soft">
                        {voiceCount} voice examples currently guiding this agent.
                    </p>
                    <button
                        type="button"
                        onClick={removeVoice}
                        className="px-4 py-2 bg-red-50 hover:bg-red-100 border border-red-200 text-red-700 font-semibold rounded-lg text-sm inline-flex items-center gap-2"
                    >
                        <X className="w-4 h-4" /> Remove voice
                    </button>
                </div>
            )}

            {/* Upload — phase 0 */}
            {!phase1 && (
                <div>
                    <label className="flex flex-col items-center justify-center border-2 border-dashed border-surface-border rounded-2xl py-8 px-6 hover:bg-surface-muted transition-colors cursor-pointer">
                        <Upload className="w-6 h-6 text-ink-soft mb-2" />
                        <span className="text-sm font-semibold text-ink">
                            {file ? file.name : 'Click to select a WhatsApp .txt export'}
                        </span>
                        {file && (
                            <span className="text-xs text-ink-soft mt-1">{Math.round(file.size / 1024)} KB</span>
                        )}
                        <input
                            type="file"
                            accept=".txt,text/plain"
                            className="hidden"
                            onChange={e => {
                                const f = e.target.files?.[0] || null;
                                setFile(f);
                                setPhase1(null);
                                setSelectedSender('');
                            }}
                        />
                    </label>
                    {file && (
                        <div className="flex justify-end mt-4">
                            <button
                                type="button"
                                onClick={parseSenders}
                                disabled={uploading}
                                className="px-5 py-2.5 bg-brand-500 hover:bg-brand-600 disabled:opacity-50 text-white font-semibold rounded-xl text-sm inline-flex items-center gap-2"
                            >
                                {uploading ? <Loader2 className="w-4 h-4 animate-spin" /> : <Upload className="w-4 h-4" />}
                                Parse chat
                            </button>
                        </div>
                    )}
                </div>
            )}

            {/* Phase 1 — sender picker */}
            {phase1 && (
                <div className="space-y-4">
                    <p className="text-sm text-ink">
                        Found <b>{phase1.total_messages}</b> messages across <b>{phase1.senders.length}</b> senders.
                        Which one is <b>you</b>?
                    </p>
                    <div className="space-y-2">
                        {phase1.senders.map(s => (
                            <label
                                key={s.name}
                                className={
                                    'flex items-center justify-between p-3.5 border-2 rounded-xl cursor-pointer transition-all ' +
                                    (selectedSender === s.name
                                        ? 'border-brand-500 bg-brand-50'
                                        : 'border-surface-border bg-surface hover:border-brand-300 hover:bg-surface-muted')
                                }
                            >
                                <div className="flex items-center gap-3">
                                    <input
                                        type="radio"
                                        checked={selectedSender === s.name}
                                        onChange={() => setSelectedSender(s.name)}
                                        className="w-4 h-4 accent-brand-500"
                                    />
                                    <span className="text-sm font-medium text-ink">{s.name}</span>
                                </div>
                                <span className="text-xs text-ink-soft font-medium">{s.count} messages</span>
                            </label>
                        ))}
                    </div>
                    <div className="flex justify-between pt-2">
                        <button
                            type="button"
                            onClick={() => { setPhase1(null); setFile(null); setSelectedSender(''); }}
                            className="px-4 py-2 text-sm font-medium text-ink-soft hover:text-ink"
                        >
                            Cancel
                        </button>
                        <button
                            type="button"
                            onClick={saveVoice}
                            disabled={saving || !selectedSender}
                            className="px-5 py-2.5 bg-brand-500 hover:bg-brand-600 disabled:opacity-50 disabled:cursor-not-allowed text-white font-semibold rounded-xl text-sm inline-flex items-center gap-2"
                        >
                            {saving ? <Loader2 className="w-4 h-4 animate-spin" /> : <CheckCircle2 className="w-4 h-4" />}
                            Save voice
                        </button>
                    </div>
                </div>
            )}
        </div>
    );
}

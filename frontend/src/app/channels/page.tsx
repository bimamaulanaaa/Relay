'use client';

import { useEffect, useState } from 'react';
import Sidebar from '@/components/Sidebar';
import api from '@/lib/api';
import { toast, confirmDialog } from '@/lib/toast';
import { QrCode, Phone, PowerOff, Bot, Plus, Wifi, AlertTriangle, RefreshCw, Check, Loader2 } from 'lucide-react';

export default function Channels() {
    const [channels, setChannels] = useState<any[]>([]);
    const [agents, setAgents] = useState<any[]>([]);
    
    const [waStatuses, setWaStatuses] = useState<Record<string, any>>({});
    const [qrCodes, setQrCodes] = useState<Record<string, string>>({});
    const [qrCodeData, setQrCodeData] = useState<{qr: string, device_id: string} | null>(null);
    
    // New channel name input
    const [newChannelName, setNewChannelName] = useState('');
    const [showNameInput, setShowNameInput] = useState(false);

    // Per-channel scoped-orchestration editor. undefined => editor closed;
    // an array (possibly empty) => editor open with that working selection.
    const [scopedEditor, setScopedEditor] = useState<Record<string, string[] | undefined>>({});

    const [loading, setLoading] = useState(true);

    useEffect(() => {
        fetchChannels();
        fetchAgents();
    }, []);

    const fetchAgents = async () => {
        try {
            const res = await api.get('/agents/');
            setAgents(res.data || []);
        } catch (err) {
            console.error('Failed to fetch agents', err);
        }
    };

    const fetchChannels = async () => {
        try {
            const res = await api.get('/tenants/');
            const data = res.data || [];
            
            const waChannels = data.filter((c: any) => c.type === 'WHATSAPP_UNOFFICIAL');
            waChannels.forEach((c: any) => {
                if (c.device_id) checkWaStatus(c.device_id);
            });
            
            setChannels(data);
        } catch (err) {
            console.error(err);
        } finally {
            setLoading(false);
        }
    };

    const checkWaStatus = async (device_id: string) => {
        try {
            const res = await api.get(`/channels/whatsapp/status?device_id=${device_id}`);
            setWaStatuses(prev => ({ ...prev, [device_id]: res.data }));
        } catch (err) {
            console.error(err);
        }
    };

    const fetchQRNew = async () => {
        const name = newChannelName.trim() || 'WhatsApp';
        try {
            const res = await api.get(`/channels/whatsapp/qr?channel_name=${encodeURIComponent(name)}`);
            const data = res.data;
            setQrCodeData(data);

            // WhatsApp QR codes expire in ~30 seconds. We poll for two things
            // on separate intervals: status (fast, cheap — 5s) and a fresh QR
            // (every 20s so it never expires under the user's eyes). Both stop
            // once the device is connected or after 3 minutes.
            const stopAt = Date.now() + 3 * 60_000;

            const statusInt = setInterval(async () => {
                if (Date.now() > stopAt) { clearInterval(statusInt); return; }
                try {
                    const statusRes = await api.get(`/channels/whatsapp/status?device_id=${data.device_id}`);
                    if (statusRes.data.connected) {
                        clearInterval(statusInt);
                        clearInterval(qrInt);
                        setWaStatuses(prev => ({ ...prev, [data.device_id]: statusRes.data }));
                        setQrCodeData(null);
                        setShowNameInput(false);
                        setNewChannelName('');
                        fetchChannels();
                    }
                } catch (e) { }
            }, 5000);

            const qrInt = setInterval(async () => {
                if (Date.now() > stopAt) { clearInterval(qrInt); return; }
                try {
                    const r = await api.get(`/channels/whatsapp/qr?device_id=${data.device_id}`);
                    setQrCodeData(prev => (prev && prev.device_id === data.device_id ? { ...prev, qr: r.data.qr } : prev));
                } catch (e) { }
            }, 20000);
        } catch (err: any) {
            if (err?.__handled || err?.response?.status === 402) return; // plan-gate toast already shown
            toast.error('Failed to get QR Code. Backend might be down.');
        }
    };

    const fetchQRForDevice = async (device_id: string) => {
        try {
            const res = await api.get(`/channels/whatsapp/qr?device_id=${device_id}`);
            setQrCodes(prev => ({ ...prev, [device_id]: res.data.qr }));

            const stopAt = Date.now() + 3 * 60_000;

            const statusInt = setInterval(async () => {
                if (Date.now() > stopAt) { clearInterval(statusInt); return; }
                try {
                    const statusRes = await api.get(`/channels/whatsapp/status?device_id=${device_id}`);
                    if (statusRes.data.connected) {
                        clearInterval(statusInt);
                        clearInterval(qrInt);
                        setWaStatuses(prev => ({ ...prev, [device_id]: statusRes.data }));
                        setQrCodes(prev => ({ ...prev, [device_id]: '' }));
                        fetchChannels();
                    }
                } catch (e) { }
            }, 5000);

            // Re-fetch a fresh QR image every 20s so it never expires under
            // the user's eyes (WhatsApp QRs are valid for ~30s).
            const qrInt = setInterval(async () => {
                if (Date.now() > stopAt) { clearInterval(qrInt); return; }
                try {
                    const r = await api.get(`/channels/whatsapp/qr?device_id=${device_id}`);
                    setQrCodes(prev => ({ ...prev, [device_id]: r.data.qr }));
                } catch (e) { }
            }, 20000);
        } catch (err: any) {
            if (err?.__handled || err?.response?.status === 402) return; // plan-gate toast already shown
            toast.error('Failed to get QR Code. Backend might be down.');
        }
    };

    const disconnectWa = async (device_id: string) => {
        try {
            await api.post(`/channels/whatsapp/disconnect?device_id=${device_id}`);
            setWaStatuses(prev => ({ ...prev, [device_id]: { connected: false } }));
            fetchChannels();
        } catch (err) {
            toast.error('Failed to disconnect');
        }
    };

    const parseScopedIds = (raw: any): string[] => {
        if (!raw) return [];
        try {
            const arr = typeof raw === 'string' ? JSON.parse(raw) : raw;
            return Array.isArray(arr) ? arr.filter((x) => typeof x === 'string') : [];
        } catch {
            return [];
        }
    };

    const handleAssignAgent = async (channelId: string, agentId: string) => {
        try {
            await api.put(`/tenants/channels/${channelId}/agent`, { ai_agent_id: agentId });
            fetchChannels();
        } catch (err) {
            toast.error('Failed to assign AI Agent');
        }
    };

    // Called when the mode <select> changes. Selecting "scoped" opens the
    // agent picker instead of hitting the API — we need a selection first.
    const handleModeChange = (channel: any, value: string) => {
        if (value === 'scoped') {
            const existing = parseScopedIds(channel.orchestration_agent_ids);
            setScopedEditor(prev => ({
                ...prev,
                [channel.id]: existing.length ? existing : agents.map(a => a.id),
            }));
            return;
        }
        setScopedEditor(prev => ({ ...prev, [channel.id]: undefined }));
        handleAssignAgent(channel.id, value);
    };

    const toggleScopedAgent = (channelId: string, agentId: string) => {
        setScopedEditor(prev => {
            const cur = prev[channelId] || [];
            return {
                ...prev,
                [channelId]: cur.includes(agentId)
                    ? cur.filter(id => id !== agentId)
                    : [...cur, agentId],
            };
        });
    };

    const handleSaveScoped = async (channelId: string) => {
        const agentIds = scopedEditor[channelId] || [];
        if (agentIds.length === 0) {
            toast.error('Pick at least one agent for smart routing.');
            return;
        }
        try {
            await api.put(`/tenants/channels/${channelId}/agent`, { agent_ids: agentIds });
            toast.success(`Smart routing across ${agentIds.length} agent${agentIds.length > 1 ? 's' : ''}.`);
            setScopedEditor(prev => ({ ...prev, [channelId]: undefined }));
            fetchChannels();
        } catch (err) {
            toast.error('Failed to update smart routing');
        }
    };

    const handleSetFallbackNumber = async (channelId: string, fallbackNumber: string) => {
        try {
            await api.put(`/tenants/channels/${channelId}/config`, { fallback_number: fallbackNumber });
            fetchChannels();
        } catch (err) {
            toast.error('Failed to set fallback number');
        }
    };

    const handleToggleTestMode = async (channel: any, enable: boolean) => {
        const channelId = channel.id;
        // Going live means the AI replies to EVERY incoming number — confirm first.
        if (!enable) {
            // Human fallback is mandatory before going live so escalations have
            // somewhere to go.
            if (!channel.fallback_number || !String(channel.fallback_number).trim()) {
                toast.error('Set a Human Fallback number before going live — the AI needs someone to hand off to.');
                return;
            }
            const ok = await confirmDialog({
                message: 'Go live? Your AI will start replying to ALL incoming WhatsApp messages on this number, not just your allowlisted test numbers.',
                confirmLabel: 'Go live',
                danger: true,
            });
            if (!ok) return;
        }
        try {
            await api.put(`/tenants/channels/${channelId}/config`, { test_mode: enable });
            toast.success(enable ? 'Test mode on — AI only replies to allowed numbers.' : 'Live — AI now replies to everyone.');
            fetchChannels();
        } catch (err) {
            toast.error('Failed to update test mode');
        }
    };

    const handleResync = async (device_id: string) => {
        if (!device_id) {
            toast.error('Re-sync unavailable: this channel has no device_id. Reconnect it via QR.');
            return;
        }
        try {
            await api.post(`/channels/whatsapp/resync?device_id=${device_id}`);
            // Optimistically reflect running state, then poll real status.
            setWaStatuses(prev => ({ ...prev, [device_id]: { ...(prev[device_id] || {}), sync_status: 'running' } }));
            checkWaStatus(device_id);
        } catch (err: any) {
            const detail = err?.response?.data?.error || err?.message || 'unknown error';
            const status = err?.response?.status;
            console.error('[resync] failed', { status, detail, device_id, err });
            toast.error(`Failed to start re-sync: ${status ? status + ' — ' : ''}${detail}`);
        }
    };

    // While any channel is mid-sync, poll its status every 10s so the UI flips
    // to "Synced" automatically once SyncHistory finishes its passes.
    useEffect(() => {
        const running = Object.entries(waStatuses)
            .filter(([, s]) => s?.sync_status === 'running')
            .map(([id]) => id);
        if (running.length === 0) return;
        const interval = setInterval(() => {
            running.forEach(id => checkWaStatus(id));
        }, 10000);
        return () => clearInterval(interval);
    }, [waStatuses]);

    // Only show connected channels as cards
    const connectedChannels = channels.filter(c => c.type === 'WHATSAPP_UNOFFICIAL' && c.status === 'CONNECTED');

    return (
        <div className="flex h-screen bg-surface-muted text-ink">
            <Sidebar />
            <div className="flex-1 overflow-auto p-8 custom-scrollbar">
                <h1 className="text-3xl font-bold text-ink mb-2 tracking-tight">Connected Channels</h1>
                <p className="text-ink-soft mb-8 font-medium">Manage WhatsApp integrations for your workspace.</p>

                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-4">

                    {/* Render CONNECTED WhatsApp Channels Only */}
                    {connectedChannels.map((channel) => {
                        const deviceId = channel.device_id;
                        const status = waStatuses[deviceId];
                        const isConnected = status?.connected || channel.status === 'CONNECTED';

                        return (
                            <div key={channel.id} className="bg-surface border border-surface-border rounded-2xl shadow-card p-5 flex flex-col relative overflow-hidden group hover:border-brand-500/40 transition-colors">
                                <div className="flex items-center gap-3 mb-4">
                                    <div className="w-10 h-10 rounded-xl flex items-center justify-center bg-wa/10 text-wa ring-1 ring-wa/20 shrink-0">
                                        <Phone className="w-5 h-5" />
                                    </div>
                                    <div className="min-w-0 flex-1">
                                        <h2 className="text-base font-semibold text-ink tracking-tight truncate">{channel.name}</h2>
                                        <p className="text-[10px] font-medium text-ink-soft uppercase tracking-wider">WhatsApp Web</p>
                                    </div>
                                    <div className="flex items-center gap-1.5 px-2 py-1 rounded-full bg-wa/10 border border-wa/20 shrink-0">
                                        <span className="h-1.5 w-1.5 bg-wa rounded-full animate-pulse" />
                                        <span className="text-[10px] font-semibold text-wa">Connected</span>
                                    </div>
                                </div>

                                {status?.phone && !status.phone.startsWith('tenant-') && (
                                    <div className="text-xs text-ink-muted font-medium mb-3 px-1">{status.phone}</div>
                                )}

                                <div className="space-y-3">
                                    {(() => {
                                        const scopedIds = parseScopedIds(channel.orchestration_agent_ids);
                                        const editorSelection = scopedEditor[channel.id];
                                        const editorOpen = editorSelection !== undefined;
                                        const currentMode = channel.orchestration_mode
                                            ? (scopedIds.length > 0 ? 'scoped' : 'orchestration')
                                            : (channel.ai_agent_id || '');
                                        const selectValue = editorOpen ? 'scoped' : currentMode;
                                        const isOrchestrated = channel.orchestration_mode || editorOpen;
                                        return (
                                    <div>
                                        <label className="text-[10px] font-semibold text-ink-soft flex items-center uppercase tracking-wider mb-1.5">
                                            <Bot className="w-3 h-3 mr-1.5 text-brand-600" />
                                            Assigned Agent
                                        </label>
                                        <select
                                            value={selectValue}
                                            onChange={(e) => handleModeChange(channel, e.target.value)}
                                            className={`w-full text-sm py-2 px-2.5 bg-surface border rounded-lg focus:ring-2 focus:ring-brand-200 focus:border-brand-500 outline-none cursor-pointer ${isOrchestrated ? 'border-brand-500/50 text-brand-600' : 'border-surface-border text-ink'}`}
                                        >
                                            <option value="">🧑 Human Only</option>
                                            <option value="orchestration">⚡ Orchestration (All Agents)</option>
                                            <option value="scoped">🎯 Smart Routing (Choose Agents)</option>
                                            <optgroup label="Single Agent">
                                                {agents.map(agent => (
                                                    <option key={agent.id} value={agent.id}>{agent.name}</option>
                                                ))}
                                            </optgroup>
                                        </select>

                                        {editorOpen ? (
                                            <div className="mt-2 p-2.5 bg-surface-muted border border-brand-500/30 rounded-lg space-y-2">
                                                <p className="text-[10px] font-semibold text-ink-soft uppercase tracking-wider">Route among</p>
                                                <div className="space-y-1 max-h-40 overflow-auto custom-scrollbar">
                                                    {agents.length === 0 && (
                                                        <p className="text-[11px] text-ink-soft">No agents yet — create one first.</p>
                                                    )}
                                                    {agents.map(agent => {
                                                        const checked = (editorSelection || []).includes(agent.id);
                                                        return (
                                                            <label key={agent.id} className="flex items-center gap-2 text-sm text-ink cursor-pointer py-0.5">
                                                                <input
                                                                    type="checkbox"
                                                                    checked={checked}
                                                                    onChange={() => toggleScopedAgent(channel.id, agent.id)}
                                                                    className="rounded border-surface-border text-brand-600 focus:ring-brand-200"
                                                                />
                                                                <span className="truncate">{agent.name}</span>
                                                            </label>
                                                        );
                                                    })}
                                                </div>
                                                <div className="flex items-center gap-2 pt-1">
                                                    <button
                                                        type="button"
                                                        onClick={() => handleSaveScoped(channel.id)}
                                                        className="flex-1 py-1.5 bg-brand-500 hover:bg-brand-600 text-white text-xs font-semibold rounded-md transition-colors"
                                                    >
                                                        Save
                                                    </button>
                                                    <button
                                                        type="button"
                                                        onClick={() => setScopedEditor(prev => ({ ...prev, [channel.id]: undefined }))}
                                                        className="flex-1 py-1.5 bg-surface text-ink-muted hover:text-ink border border-surface-border text-xs font-semibold rounded-md transition-colors"
                                                    >
                                                        Cancel
                                                    </button>
                                                </div>
                                            </div>
                                        ) : channel.orchestration_mode && scopedIds.length > 0 ? (
                                            <p className="text-[10px] text-brand-600/80 mt-1">
                                                Smart routing across {scopedIds.length} agent{scopedIds.length > 1 ? 's' : ''}.
                                            </p>
                                        ) : channel.orchestration_mode ? (
                                            <p className="text-[10px] text-brand-600/80 mt-1">Auto-routed to the best agent.</p>
                                        ) : null}
                                    </div>
                                        );
                                    })()}

                                    <div>
                                        <label className="text-[10px] font-semibold text-ink-soft flex items-center uppercase tracking-wider mb-1.5">
                                            <AlertTriangle className="w-3 h-3 mr-1.5 text-yellow-500" />
                                            Human Fallback
                                            <span className="ml-1 text-red-500">*</span>
                                        </label>
                                        <div className="relative">
                                            <span className="absolute inset-y-0 left-0 flex items-center pl-2.5 text-ink-soft text-sm">+</span>
                                            <input
                                                type="text"
                                                placeholder="6281234567890 (required)"
                                                defaultValue={channel.fallback_number || ''}
                                                onBlur={(e) => handleSetFallbackNumber(channel.id, e.target.value)}
                                                className={`w-full text-sm py-2 pl-6 pr-2.5 bg-surface border rounded-lg focus:ring-2 focus:ring-brand-200 focus:border-brand-500 outline-none text-ink placeholder:text-ink-faint ${channel.fallback_number ? 'border-surface-border' : 'border-red-300'}`}
                                            />
                                        </div>
                                        {!channel.fallback_number && (
                                            <p className="text-[10px] text-red-500 mt-1">Required before you can go live.</p>
                                        )}
                                    </div>

                                    <div>
                                        <label className="text-[10px] font-semibold text-ink-soft flex items-center uppercase tracking-wider mb-1.5">
                                            <Wifi className="w-3 h-3 mr-1.5 text-brand-600" />
                                            AI Replies
                                        </label>
                                        <div className={`flex items-center justify-between gap-3 px-3 py-2.5 bg-surface border rounded-lg ${channel.test_mode ? 'border-red-300' : 'border-emerald-300'}`}>
                                            <div className="min-w-0">
                                                <p className={`text-sm font-semibold ${channel.test_mode ? 'text-red-600' : 'text-emerald-600'}`}>{channel.test_mode ? 'Test mode' : 'Live'}</p>
                                                <p className="text-[10px] text-ink-soft leading-tight">
                                                    {channel.test_mode
                                                        ? 'Only replies to allowed numbers.'
                                                        : 'Replies to everyone.'}
                                                </p>
                                            </div>
                                            <button
                                                type="button"
                                                role="switch"
                                                aria-checked={channel.test_mode}
                                                onClick={() => handleToggleTestMode(channel, !channel.test_mode)}
                                                className={`relative inline-flex h-6 w-11 shrink-0 items-center rounded-full transition-colors ${channel.test_mode ? 'bg-red-500' : 'bg-emerald-500'}`}
                                                title={channel.test_mode ? 'Turn off test mode (go live)' : 'Turn on test mode'}
                                            >
                                                <span className={`inline-block h-4 w-4 transform rounded-full bg-white shadow transition-transform ${channel.test_mode ? 'translate-x-6' : 'translate-x-1'}`} />
                                            </button>
                                        </div>
                                    </div>

                                    <div className="flex items-center justify-between gap-2 px-1 pt-1 text-[11px] text-ink-soft">
                                        <span className="flex items-center gap-1.5 truncate">
                                            {status?.sync_status === 'running' ? (
                                                <>
                                                    <Loader2 className="w-3 h-3 animate-spin text-brand-600" />
                                                    <span>Syncing history…</span>
                                                </>
                                            ) : status?.sync_status === 'done' ? (
                                                <>
                                                    <Check className="w-3 h-3 text-emerald-600" />
                                                    <span>History synced</span>
                                                </>
                                            ) : (
                                                <>
                                                    <span className="w-3 h-3" />
                                                    <span>History pending</span>
                                                </>
                                            )}
                                        </span>
                                        <button
                                            onClick={() => handleResync(deviceId)}
                                            disabled={status?.sync_status === 'running'}
                                            className="flex items-center gap-1 text-brand-600 hover:text-brand-700 disabled:opacity-40 disabled:cursor-not-allowed transition-colors"
                                            title="Re-fetch chat history from WhatsApp"
                                        >
                                            <RefreshCw className="w-3 h-3" />
                                            Re-sync
                                        </button>
                                    </div>

                                    <button
                                        onClick={() => disconnectWa(deviceId)}
                                        className="w-full py-2 bg-red-50 text-red-600 hover:bg-red-100 text-sm font-semibold rounded-lg transition-colors border border-red-200 flex items-center justify-center"
                                    >
                                        <PowerOff className="w-3.5 h-3.5 mr-1.5" />
                                        Disconnect
                                    </button>
                                </div>
                            </div>
                        );
                    })}

                    {/* Add New WhatsApp Number Panel */}
                    <div className="bg-surface border-2 border-surface-border border-dashed rounded-2xl p-5 flex flex-col items-center justify-center hover:border-brand-500/50 transition-colors min-h-[260px]">
                        {!qrCodeData && !showNameInput ? (
                            <div className="text-center">
                                <div className="w-12 h-12 bg-surface-muted text-ink-soft rounded-xl flex items-center justify-center mb-3 mx-auto ring-1 ring-surface-border">
                                    <Plus className="w-6 h-6" />
                                </div>
                                <h2 className="text-base font-semibold text-ink mb-1 tracking-tight">Add New WhatsApp</h2>
                                <p className="text-xs text-ink-soft mb-4 px-2">
                                    Connect another number to your workspace.
                                </p>
                                <button
                                    onClick={() => setShowNameInput(true)}
                                    className="px-4 py-2 bg-wa hover:bg-[#128C7E] text-white text-sm font-semibold rounded-lg transition-colors shadow-soft shadow-wa/20 flex items-center mx-auto"
                                >
                                    <QrCode className="w-4 h-4 mr-2" />
                                    Connect WhatsApp
                                </button>
                            </div>
                        ) : !qrCodeData && showNameInput ? (
                            <div className="text-center w-full space-y-4">
                                <div className="w-12 h-12 bg-wa/10 text-wa rounded-xl flex items-center justify-center mx-auto ring-1 ring-wa/20">
                                    <Wifi className="w-6 h-6" />
                                </div>
                                <div>
                                    <h2 className="text-base font-semibold text-ink tracking-tight">Name your channel</h2>
                                    <p className="text-xs text-ink-soft mt-1">Give this connection a friendly name.</p>
                                </div>
                                <input
                                    type="text"
                                    value={newChannelName}
                                    onChange={(e) => setNewChannelName(e.target.value)}
                                    placeholder="e.g. Support, Sales..."
                                    className="w-full px-3 py-2.5 bg-surface-muted border border-surface-border rounded-lg focus:ring-2 focus:ring-brand-200 focus:border-brand-500 focus:outline-none text-center text-ink placeholder:text-ink-faint text-sm"
                                    autoFocus
                                />
                                <div className="space-y-2">
                                    <button
                                        onClick={fetchQRNew}
                                        className="w-full py-2 bg-wa hover:bg-[#128C7E] text-white text-sm font-semibold rounded-lg transition-colors shadow-soft shadow-wa/20 flex items-center justify-center"
                                    >
                                        <QrCode className="w-4 h-4 mr-2" />
                                        Generate QR
                                    </button>
                                    <button
                                        onClick={() => { setShowNameInput(false); setNewChannelName(''); }}
                                        className="w-full py-2 bg-surface-muted text-ink-muted hover:bg-surface-sunken hover:text-ink text-sm font-semibold rounded-lg transition-colors"
                                    >
                                        Cancel
                                    </button>
                                </div>
                            </div>
                        ) : (
                            <div className="space-y-3 w-full text-center">
                                <div>
                                    <h2 className="text-base font-semibold text-ink tracking-tight">Scan QR Code</h2>
                                    <p className="text-[10px] text-brand-600 font-semibold uppercase tracking-widest mt-0.5">{newChannelName || 'WhatsApp'}</p>
                                </div>
                                <div className="bg-white p-3 rounded-xl mx-auto flex items-center justify-center w-44 h-44 ring-2 ring-wa/20">
                                    <img
                                        src={qrCodeData!.qr}
                                        alt="WhatsApp QR Code"
                                        className="w-full h-full object-contain bg-white rounded-lg"
                                        onError={(e) => { (e.target as HTMLImageElement).src = `https://api.qrserver.com/v1/create-qr-code/?size=250x250&data=${encodeURIComponent(qrCodeData!.qr)}`; }}
                                    />
                                </div>
                                <p className="text-[11px] text-ink-soft bg-surface-muted py-2 px-3 rounded-lg border border-surface-border">Scan in WhatsApp → <span className="text-ink font-semibold">Linked Devices</span></p>
                                <button onClick={() => { setQrCodeData(null); setShowNameInput(false); setNewChannelName(''); }} className="w-full py-2 bg-surface-muted text-ink-muted hover:bg-surface-sunken hover:text-ink text-sm font-semibold rounded-lg transition-colors">Cancel</button>
                            </div>
                        )}
                    </div>

                    
                </div>
            </div>
        </div>
    );
}

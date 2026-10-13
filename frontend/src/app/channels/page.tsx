'use client';

import { useEffect, useRef, useState, type FormEvent } from 'react';
import Link from 'next/link';
import { Check, QrCode } from 'lucide-react';
import Sidebar from '@/components/Sidebar';
import {
    Badge,
    Button,
    Card,
    CardBody,
    CardFooter,
    CardHeader,
    Checkbox,
    EmptyState,
    Field,
    Input,
    Notice,
    PageHeader,
    Select,
    Skeleton,
    Spinner,
    StatusDot,
    Switch,
    buttonClasses,
    linkClasses,
} from '@/components/ui';
import api from '@/lib/api';
import { toast, confirmDialog } from '@/lib/toast';
import { useT } from '@/lib/i18n/client';

// The status check reports the paired number as digits, sometimes with a
// device suffix (":12@s.whatsapp.net"). Show it the way people write it:
// +62 812-2718-3344. Anything unexpected is shown as it came.
function formatPhone(raw: string): string {
    const digits = raw.split(/[:@]/)[0];
    if (!/^\d{8,15}$/.test(digits)) return raw;
    if (!digits.startsWith('62')) return `+${digits}`;
    const rest = digits.slice(2);
    return `+62 ${[rest.slice(0, 3), rest.slice(3, 7), rest.slice(7)].filter(Boolean).join('-')}`;
}

const LOAD_TIMEOUT_MS = 20_000;

export default function Channels() {
    const t = useT('channels');
    const tc = useT('common');
    const tn = useT('nav');
    const [channels, setChannels] = useState<any[]>([]);
    const [agents, setAgents] = useState<any[]>([]);

    const [waStatuses, setWaStatuses] = useState<Record<string, any>>({});
    const [qrCodes, setQrCodes] = useState<Record<string, string>>({});
    const [qrCodeData, setQrCodeData] = useState<{qr: string, device_id: string} | null>(null);

    // New channel name input
    const [newChannelName, setNewChannelName] = useState('');
    const [showNameInput, setShowNameInput] = useState(false);

    // Connect flow feedback: a QR request in flight, the plan's number limit
    // (the backend answered 402), a QR whose refresh window ran out, and a QR
    // image that failed to load (its URL, so a refreshed code clears it).
    const [requestingQr, setRequestingQr] = useState(false);
    const [limitReached, setLimitReached] = useState(false);
    const [qrExpired, setQrExpired] = useState(false);
    const [brokenQr, setBrokenQr] = useState<string | null>(null);
    // The device whose QR is on screen. Polls for an older device must not
    // mark the current code as expired.
    const activeDeviceRef = useRef<string | null>(null);

    // Per-channel scoped-orchestration editor. undefined => editor closed;
    // an array (possibly empty) => editor open with that working selection.
    const [scopedEditor, setScopedEditor] = useState<Record<string, string[] | undefined>>({});

    const [loading, setLoading] = useState(true);
    const [loadError, setLoadError] = useState(false);

    useEffect(() => {
        fetchChannels();
        fetchAgents();
    }, []);

    // Never an endless skeleton: if the first load hangs, show the error with
    // Retry. A late answer still fills the page (fetchChannels clears the error).
    useEffect(() => {
        if (!loading) return;
        const timer = setTimeout(() => {
            setLoading(false);
            setLoadError(true);
        }, LOAD_TIMEOUT_MS);
        return () => clearTimeout(timer);
    }, [loading]);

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
            setLoadError(false);
        } catch (err) {
            console.error(err);
            setLoadError(true);
        } finally {
            setLoading(false);
        }
    };

    const retryLoad = () => {
        setLoading(true);
        setLoadError(false);
        fetchChannels();
        fetchAgents();
    };

    const checkWaStatus = async (device_id: string) => {
        try {
            const res = await api.get(`/channels/whatsapp/status?device_id=${device_id}`);
            setWaStatuses(prev => ({ ...prev, [device_id]: res.data }));
        } catch (err) {
            console.error(err);
            // Without an answer the card says "status unknown" rather than
            // "checking…" forever. A status it already knew stays on screen.
            setWaStatuses(prev => (prev[device_id] ? prev : { ...prev, [device_id]: { check_failed: true } }));
        }
    };

    const fetchQRNew = async () => {
        const name = newChannelName.trim() || 'WhatsApp';
        setRequestingQr(true);
        setLimitReached(false);
        try {
            const res = await api.get(`/channels/whatsapp/qr?channel_name=${encodeURIComponent(name)}`);
            const data = res.data;
            activeDeviceRef.current = data.device_id;
            setQrExpired(false);
            setBrokenQr(null);
            setQrCodeData(data);

            // WhatsApp QR codes expire in ~30 seconds. We poll for two things
            // on separate intervals: status (fast, cheap — 5s) and a fresh QR
            // (every 20s so it never expires under the user's eyes). Both stop
            // once the device is connected or after 3 minutes.
            const stopAt = Date.now() + 3 * 60_000;

            const statusInt = setInterval(async () => {
                if (Date.now() > stopAt) {
                    clearInterval(statusInt);
                    // The QR refresh stops too, so the code on screen can no
                    // longer be scanned: say so instead of leaving a dead code.
                    if (activeDeviceRef.current === data.device_id) setQrExpired(true);
                    return;
                }
                try {
                    const statusRes = await api.get(`/channels/whatsapp/status?device_id=${data.device_id}`);
                    if (statusRes.data.connected) {
                        clearInterval(statusInt);
                        clearInterval(qrInt);
                        if (activeDeviceRef.current === data.device_id) activeDeviceRef.current = null;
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
            // 402 = the plan's number limit. lib/api.ts already toasts it; the
            // notice in the connect card keeps the way out on screen.
            if (err?.response?.status === 402) setLimitReached(true);
            if (err?.__handled || err?.response?.status === 402) return; // plan-gate toast already shown
            toast.error(t('errors.qrFailed'));
        } finally {
            setRequestingQr(false);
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
            toast.error(t('errors.qrFailed'));
        }
    };

    const openConnect = () => {
        setLimitReached(false);
        setShowNameInput(true);
    };

    const closeConnect = () => {
        activeDeviceRef.current = null;
        setQrCodeData(null);
        setShowNameInput(false);
        setNewChannelName('');
        setQrExpired(false);
        setLimitReached(false);
    };

    const submitName = (e: FormEvent) => {
        e.preventDefault();
        if (!requestingQr) fetchQRNew();
    };

    const disconnectWa = async (device_id: string, name: string) => {
        // Disconnecting logs Relay out of WhatsApp on this number; getting it
        // back means scanning a new QR, so it is confirmed first.
        const ok = await confirmDialog({
            title: t('confirm.disconnectTitle', { name }),
            message: t('confirm.disconnectMessage'),
            confirmLabel: tc('actions.disconnect'),
            danger: true,
        });
        if (!ok) return;
        try {
            await api.post(`/channels/whatsapp/disconnect?device_id=${device_id}`);
            setWaStatuses(prev => ({ ...prev, [device_id]: { connected: false } }));
            toast.success(t('toast.disconnected', { name }));
            fetchChannels();
        } catch (err) {
            toast.error(t('errors.disconnectFailed'));
        }
    };

    const parseStringList = (raw: any): string[] => {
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
            toast.success(t('toast.routingSaved'));
            fetchChannels();
        } catch (err) {
            toast.error(t('errors.assignFailed'));
        }
    };

    // Called when the "who replies" Select changes. Selecting "scoped" opens the
    // agent picker instead of hitting the API — we need a selection first.
    const handleModeChange = (channel: any, value: string) => {
        if (value === 'scoped') {
            const existing = parseStringList(channel.orchestration_agent_ids);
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
            toast.error(t('errors.pickAgent'));
            return;
        }
        try {
            await api.put(`/tenants/channels/${channelId}/agent`, { agent_ids: agentIds });
            toast.success(t('toast.routingSaved'));
            setScopedEditor(prev => ({ ...prev, [channelId]: undefined }));
            fetchChannels();
        } catch (err) {
            toast.error(t('errors.routingFailed'));
        }
    };

    const handleSetFallbackNumber = async (channel: any, fallbackNumber: string) => {
        // Saved on blur: leaving the field without changing it saves nothing
        // (and doesn't toast "saved" for nothing).
        if (fallbackNumber === (channel.fallback_number || '')) return;
        try {
            await api.put(`/tenants/channels/${channel.id}/config`, { fallback_number: fallbackNumber });
            toast.success(fallbackNumber ? t('toast.fallbackSaved') : t('toast.fallbackRemoved'));
            fetchChannels();
        } catch (err) {
            toast.error(t('errors.fallbackFailed'));
        }
    };

    const handleToggleTestMode = async (channel: any, enable: boolean) => {
        const channelId = channel.id;
        // Going live means the AI replies to EVERY incoming number — confirm first.
        if (!enable) {
            // Human fallback is mandatory before going live so escalations have
            // somewhere to go.
            if (!channel.fallback_number || !String(channel.fallback_number).trim()) {
                toast.error(t('errors.fallbackRequired'));
                return;
            }
            const ok = await confirmDialog({
                title: t('confirm.goLiveTitle'),
                message: t('confirm.goLiveMessage', { name: channel.name }),
                confirmLabel: t('confirm.goLiveLabel'),
                danger: true,
            });
            if (!ok) return;
        }
        try {
            await api.put(`/tenants/channels/${channelId}/config`, { test_mode: enable });
            toast.success(enable ? t('toast.testModeOn') : t('toast.liveOn'));
            fetchChannels();
        } catch (err) {
            toast.error(t('errors.testModeFailed'));
        }
    };

    const handleResync = async (device_id: string) => {
        if (!device_id) {
            toast.error(t('errors.resyncUnavailable'));
            return;
        }
        const ok = await confirmDialog({
            title: t('confirm.resyncTitle'),
            message: t('confirm.resyncMessage'),
            confirmLabel: t('confirm.resyncLabel'),
        });
        if (!ok) return;
        try {
            await api.post(`/channels/whatsapp/resync?device_id=${device_id}`);
            // Optimistically reflect running state, then poll real status.
            setWaStatuses(prev => ({ ...prev, [device_id]: { ...(prev[device_id] || {}), sync_status: 'running' } }));
            checkWaStatus(device_id);
        } catch (err: any) {
            const detail = err?.response?.data?.error || err?.message || 'unknown error';
            const status = err?.response?.status;
            console.error('[resync] failed', { status, detail, device_id, err });
            // The backend detail is English-only and technical, so it stays in the console log.
            toast.error(status === 404 ? t('errors.resyncNotFound') : t('errors.resyncFailed'));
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

    const connectOpen = showNameInput || !!qrCodeData;
    // A failed refetch keeps the numbers already on screen; only a failed
    // first load (nothing to show) becomes an error.
    const showLoadError = !loading && loadError && channels.length === 0;
    const showEmpty = !loading && !showLoadError && connectedChannels.length === 0 && !connectOpen;
    const showHeaderAction = !loading && !showLoadError && connectedChannels.length > 0 && !connectOpen;

    const qrName = newChannelName.trim() || 'WhatsApp';
    const qrBroken = !!qrCodeData && brokenQr === qrCodeData.qr;

    const connectCard = qrCodeData ? (
        <Card>
            <CardHeader title={t('qr.title')} description={t('qr.description', { name: qrName })} />
            <CardBody>
                {qrExpired || qrBroken ? (
                    <Notice
                        tone={qrBroken ? 'danger' : 'warning'}
                        role="alert"
                        action={
                            <Button variant="primary" size="sm" leadingIcon={<QrCode />} loading={requestingQr} onClick={fetchQRNew}>
                                {t('qr.newCode')}
                            </Button>
                        }
                    >
                        {qrBroken ? t('qr.broken') : t('qr.expired')}
                    </Notice>
                ) : (
                    <div className="space-y-4">
                        {/* On a phone the code is on the screen of the phone that may hold the number. */}
                        <Notice tone="info" className="sm:hidden">{t('qr.otherDevice')}</Notice>
                        <div className="flex flex-col gap-6 lg:flex-row lg:items-start">
                            <div className="mx-auto size-52 shrink-0 rounded-card border bg-white p-3 lg:mx-0">{/* design-exception: a QR code needs a white background to scan */}
                                <img
                                    src={qrCodeData.qr}
                                    alt={t('qr.alt')}
                                    className="size-full object-contain"
                                    onError={() => setBrokenQr(qrCodeData.qr)}
                                />
                            </div>
                            <div className="min-w-0 space-y-4">
                                <ol className="list-decimal space-y-2 pl-5 text-sm text-ink">
                                    <li>{t('qr.step1')}</li>
                                    <li>{t.rich('qr.step2', { b: chunks => <span className="font-semibold">{chunks}</span> })}</li>
                                    <li>{t.rich('qr.step3', { b: chunks => <span className="font-semibold">{chunks}</span> })}</li>
                                </ol>
                                <div className="space-y-1">
                                    <Spinner label={t('qr.waiting')} />
                                    <p className="text-sm text-ink-soft">{t('qr.refreshHint')}</p>
                                </div>
                            </div>
                        </div>
                    </div>
                )}
            </CardBody>
            <CardFooter>
                <Button onClick={closeConnect}>{tc('actions.cancel')}</Button>
            </CardFooter>
        </Card>
    ) : showNameInput ? (
        <Card>
            <form onSubmit={submitName}>
                <CardHeader title={t('add.title')} description={t('add.description')} />
                <CardBody className="space-y-4">
                    <Field label={t('add.nameLabel')} hint={t('add.nameHint')}>
                        <Input
                            value={newChannelName}
                            onChange={(e) => setNewChannelName(e.target.value)}
                            placeholder={t('add.namePlaceholder')}
                            autoFocus
                        />
                    </Field>
                    {limitReached && (
                        <Notice tone="warning" role="alert" title={t('limit.title')}>
                            {t('limit.body')}
                        </Notice>
                    )}
                    {/* While the plan limit blocks the scan, the limit notice is the only message. */}
                    {!limitReached && (
                        <>
                            <Notice tone="neutral" title={t('privacy.title')}>
                                <ul className="list-disc space-y-1 pl-5">
                                    <li>{t('privacy.linked')}</li>
                                    <li>{t('privacy.history')}</li>
                                    <li>{t('privacy.testMode')}</li>
                                    <li>{t('privacy.unlink')}</li>
                                </ul>
                            </Notice>
                            {/* A real risk to weigh, so it is not folded into the reassurance list above. */}
                            <Notice tone="warning" title={t('privacy.riskTitle')}>
                                {t.rich('privacy.risk', {
                                    terms: chunks => <Link href="/terms" className={linkClasses}>{chunks}</Link>,
                                })}
                            </Notice>
                        </>
                    )}
                </CardBody>
                <CardFooter>
                    <Button onClick={closeConnect}>{tc('actions.cancel')}</Button>
                    {/* At the plan limit the way forward is upgrading, so that is the one primary;
                        showing the QR again stays possible (e.g. after disconnecting a number). */}
                    <Button
                        variant={limitReached ? 'secondary' : 'primary'}
                        type="submit"
                        leadingIcon={<QrCode />}
                        loading={requestingQr}
                    >
                        {requestingQr ? t('add.generatingQr') : t('add.generateQr')}
                    </Button>
                    {limitReached && (
                        <Link href="/billing" className={buttonClasses({ variant: 'primary' })}>
                            {tc('actions.upgrade')}
                        </Link>
                    )}
                </CardFooter>
            </form>
        </Card>
    ) : null;

    return (
        <div className="flex h-screen bg-surface-muted">
            <Sidebar />
            <main className="min-w-0 flex-1 overflow-y-auto">
                <div className="mx-auto max-w-3xl px-4 py-6 sm:px-6">
                    <PageHeader
                        title={tn('channels')}
                        description={t('header.subtitle')}
                        actions={
                            showHeaderAction && (
                                <Button variant="primary" leadingIcon={<QrCode />} onClick={openConnect}>
                                    {t('add.connect')}
                                </Button>
                            )
                        }
                    />

                    <div className="space-y-6">
                        {connectCard}

                        {loading && (
                            <Card aria-busy="true">
                                <span className="sr-only">{tc('status.loading')}</span>
                                <div className="space-y-2 px-5 pt-5">
                                    <Skeleton className="w-56" />
                                    <Skeleton className="w-40" />
                                </div>
                                <div className="grid gap-4 p-5 lg:grid-cols-2">
                                    {[0, 1].map(i => (
                                        <div key={i} className="space-y-2">
                                            <Skeleton className="w-28" />
                                            <Skeleton shape="block" className="h-10 w-full" />
                                        </div>
                                    ))}
                                </div>
                            </Card>
                        )}

                        {showLoadError && (
                            <Notice
                                tone="danger"
                                role="alert"
                                action={<Button size="sm" onClick={retryLoad}>{tc('actions.retry')}</Button>}
                            >
                                {t('errors.loadFailed')}
                            </Notice>
                        )}

                        {showEmpty && (
                            <EmptyState
                                framed
                                action={
                                    <Button variant="primary" leadingIcon={<QrCode />} onClick={openConnect}>
                                        {t('add.connect')}
                                    </Button>
                                }
                            >
                                {t('add.empty')}
                            </EmptyState>
                        )}

                        {connectedChannels.map((channel) => {
                            const deviceId = channel.device_id;
                            const status = waStatuses[deviceId];

                            // Connection state comes from the live status check,
                            // never from the stored row alone.
                            const live: 'checking' | 'unknown' | 'connected' | 'offline' = !deviceId || status?.check_failed
                                ? 'unknown'
                                : status === undefined
                                  ? 'checking'
                                  : status.connected
                                    ? 'connected'
                                    : 'offline';
                            const phone = status?.phone && !status.phone.startsWith('tenant-') ? formatPhone(status.phone) : '';

                            const scopedIds = parseStringList(channel.orchestration_agent_ids);
                            const testNumbers = parseStringList(channel.allowed_numbers);
                            const editorSelection = scopedEditor[channel.id];
                            const editorOpen = editorSelection !== undefined;
                            const currentMode = channel.orchestration_mode
                                ? (scopedIds.length > 0 ? 'scoped' : 'orchestration')
                                : (channel.ai_agent_id || '');
                            const selectValue = editorOpen ? 'scoped' : currentMode;
                            const humanOnly = !channel.orchestration_mode && !channel.ai_agent_id;

                            let routingHint: string | undefined;
                            if (!editorOpen) {
                                if (channel.orchestration_mode) {
                                    routingHint = scopedIds.length > 0
                                        ? t('routing.scopedHint', { count: scopedIds.length })
                                        : t('routing.autoHint');
                                } else if (channel.ai_agent_id) {
                                    const agentName = agents.find(a => a.id === channel.ai_agent_id)?.name;
                                    routingHint = agentName ? t('routing.agentHint', { agent: agentName }) : undefined;
                                } else {
                                    routingHint = t('routing.humanHint');
                                }
                            }

                            const syncing = status?.sync_status === 'running';

                            return (
                                <Card key={channel.id}>
                                    <CardHeader
                                        title={channel.name}
                                        description={
                                            // Status first, then the number: one line on desktop,
                                            // and on a phone the number wraps whole, never mid-number.
                                            <span className="flex flex-wrap items-center gap-x-2 gap-y-1">
                                                <StatusDot
                                                    tone={live === 'connected' ? 'success' : live === 'offline' ? 'danger' : 'neutral'}
                                                    label={
                                                        live === 'connected'
                                                            ? tc('status.connected')
                                                            : live === 'offline'
                                                              ? tc('status.disconnected')
                                                              : live === 'checking'
                                                                ? t('status.checking')
                                                                : t('status.unknown')
                                                    }
                                                />
                                                {phone && (
                                                    <span className="whitespace-nowrap tabular-nums">
                                                        <span aria-hidden className="mr-2">·</span>
                                                        {phone}
                                                    </span>
                                                )}
                                            </span>
                                        }
                                    />
                                    <CardBody className="space-y-4">
                                        {live === 'offline' && (
                                            <Notice tone="danger" title={t('card.offlineTitle')}>
                                                {t('card.offlineBody')}
                                            </Notice>
                                        )}

                                        <div className="grid items-start gap-4 lg:grid-cols-2">
                                            <div className="min-w-0 space-y-3">
                                                <Field label={t('routing.label')} hint={routingHint}>
                                                    <Select value={selectValue} onChange={(e) => handleModeChange(channel, e.target.value)}>
                                                        <option value="">{t('routing.humanOnly')}</option>
                                                        <option value="orchestration">{t('routing.allAgents')}</option>
                                                        <option value="scoped">{t('routing.chooseAgents')}</option>
                                                        <optgroup label={t('routing.singleAgent')}>
                                                            {agents.map(agent => (
                                                                <option key={agent.id} value={agent.id}>{agent.name}</option>
                                                            ))}
                                                        </optgroup>
                                                    </Select>
                                                </Field>

                                                {/* The agent picker sits right under the choice that opened it, also on phones. */}
                                                {editorOpen && (
                                                    <div className="space-y-4 rounded-card bg-surface-muted p-4">
                                                        <Field label={t('routing.routeAmong')} group>
                                                            {agents.length === 0 ? (
                                                                <p className="text-sm text-ink-soft">{t('routing.noAgents')}</p>
                                                            ) : (
                                                                <div className="space-y-3">
                                                                    {agents.map(agent => (
                                                                        <Checkbox
                                                                            key={agent.id}
                                                                            label={agent.name}
                                                                            checked={(editorSelection || []).includes(agent.id)}
                                                                            onChange={() => toggleScopedAgent(channel.id, agent.id)}
                                                                        />
                                                                    ))}
                                                                </div>
                                                            )}
                                                        </Field>
                                                        <div className="flex justify-end gap-2">
                                                            <Button
                                                                variant="ghost"
                                                                size="sm"
                                                                onClick={() => setScopedEditor(prev => ({ ...prev, [channel.id]: undefined }))}
                                                            >
                                                                {tc('actions.cancel')}
                                                            </Button>
                                                            <Button size="sm" onClick={() => handleSaveScoped(channel.id)}>
                                                                {tc('actions.save')}
                                                            </Button>
                                                        </div>
                                                    </div>
                                                )}
                                            </div>

                                            <Field
                                                label={t('fallback.label')}
                                                hint={channel.fallback_number ? t('fallback.hint') : t('fallback.requiredHint')}
                                            >
                                                <Input
                                                    prefixText="+"
                                                    inputMode="tel"
                                                    placeholder={t('fallback.placeholder')}
                                                    defaultValue={channel.fallback_number || ''}
                                                    onBlur={(e) => handleSetFallbackNumber(channel, e.target.value)}
                                                />
                                            </Field>
                                        </div>

                                        <div className="border-t pt-4">
                                            <Switch
                                                checked={!!channel.test_mode}
                                                onCheckedChange={(next) => handleToggleTestMode(channel, next)}
                                                label={t('replies.testMode')}
                                                description={
                                                    humanOnly && !editorOpen
                                                        ? t('replies.humanOnlyHint')
                                                        : !channel.test_mode
                                                          ? t('replies.liveHint')
                                                          : testNumbers.length > 0
                                                            ? t('replies.testModeHint')
                                                            : t('replies.testModeEmpty')
                                                }
                                            />
                                            {/* Read-only: the numbers test mode lets through, so "test numbers" is never an invisible list. */}
                                            {channel.test_mode && testNumbers.length > 0 && (
                                                <ul aria-label={t('replies.testNumbers')} className="mt-2 flex flex-wrap gap-2">
                                                    {testNumbers.map(n => (
                                                        <li key={n}>
                                                            <Badge>{formatPhone(n)}</Badge>
                                                        </li>
                                                    ))}
                                                </ul>
                                            )}
                                        </div>
                                    </CardBody>

                                    {/* Actions stay on the right; on a phone they wrap under the sync line. */}
                                    <div className="flex flex-wrap items-center gap-x-4 gap-y-3 border-t px-5 py-4">
                                        {/* History sync is only reported for a number that is connected
                                            right now; "not synced yet" on a disconnected number would be noise. */}
                                        {syncing ? (
                                            <Spinner label={t('sync.running')} />
                                        ) : live !== 'connected' ? null : status?.sync_status === 'done' ? (
                                            <span className="inline-flex items-center gap-1.5 text-sm text-ink-soft">
                                                <Check aria-hidden className="size-4 shrink-0 text-success" />
                                                {t('sync.done')}
                                            </span>
                                        ) : (
                                            <span className="text-sm text-ink-soft">{t('sync.pending')}</span>
                                        )}
                                        <div className="ml-auto flex flex-wrap gap-2">
                                            <Button
                                                size="sm"
                                                disabled={syncing}
                                                onClick={() => handleResync(deviceId)}
                                            >
                                                {t('sync.resync')}
                                            </Button>
                                            <Button size="sm" onClick={() => disconnectWa(deviceId, channel.name)}>
                                                {tc('actions.disconnect')}
                                            </Button>
                                        </div>
                                    </div>
                                </Card>
                            );
                        })}
                    </div>
                </div>
            </main>
        </div>
    );
}

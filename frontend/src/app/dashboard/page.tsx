'use client';

import { useEffect, useState } from 'react';
import Sidebar from '@/components/Sidebar';
import api from '@/lib/api';
import { useI18n, useT } from '@/lib/i18n/client';
import type { Formatters, TKey, Translator } from '@/lib/i18n/types';
import {
    Bot, AlertTriangle, MessageSquare, Clock, Smartphone, Wrench,
    CheckCircle2, XCircle, Loader2,
} from 'lucide-react';

// Response shape from GET /dashboard/stats — keep in sync with
// backend/internal/dashboard/handler.go.
interface Stats {
    period_days: number;
    ai_handling: {
        rate: number; // 0..1
        ai_only_conversations: number;
        escalated_conversations: number;
        total_conversations: number;
    };
    escalations: {
        count: number;
        trend: { date: string; count: number }[];
        top_reasons: { reason: string; count: number }[];
    };
    open_conversations: {
        total: number;
        unread_total: number;
        by_channel: { channel_id: string; channel_name: string; open: number; unread: number }[];
    };
    response_time: { median_seconds: number; p90_seconds: number; sample_size: number };
    devices: { channel_id: string; name: string; device_id: string | null; status: string; last_activity_at: string | null }[];
    tool_usage: { tool_name: string; count: number; succeeded: number; failed: number }[];
}

const PERIOD_OPTIONS: { value: string; labelKey: TKey<'dashboard'> }[] = [
    { value: '1', labelKey: 'period.last24h' },
    { value: '7', labelKey: 'period.last7d' },
    { value: '30', labelKey: 'period.last30d' },
    { value: '90', labelKey: 'period.last90d' },
];

// The broker stores escalation reasons as fixed English strings prefixed with
// the routing mode (backend/internal/broker/broker.go). Known ones get plain
// copy; anything else is the AI's own wording, so only the prefix is dropped.
const REASON_KEY = new Map<string, TKey<'dashboard'>>([
    ['Single Agent mode - LLM API failure', 'escalations.reasons.aiUnavailable'],
    ['Single Agent mode - question outside knowledge base', 'escalations.reasons.outsideKnowledge'],
    ['Single Agent mode - LLM called escalate_to_human (no reason given)', 'escalations.reasons.noReason'],
    ['Orchestration mode - Router LLM API failure', 'escalations.reasons.routerUnavailable'],
    ['Orchestration mode - agent could not answer', 'escalations.reasons.agentCouldNotAnswer'],
]);
const REASON_MODE_PREFIX = /^(Single Agent|Orchestration) mode - /;

// Tool calls are logged under the name the LLM sees. Integrations keep the
// name the operator gave them, so only the built-in tools get a label.
const TOOL_KEY = new Map<string, TKey<'dashboard'>>([
    ['send_image', 'tools.names.sendImage'],
    ['ask_other_agent', 'tools.names.askOtherAgent'],
    ['escalate_to_human', 'tools.names.escalateToHuman'],
]);

// The backend labels a conversation whose channel was removed with this
// placeholder (COALESCE in handler.go).
const DELETED_CHANNEL_NAME = '(deleted)';

export default function Dashboard() {
    const t = useT('dashboard');
    const tc = useT('common');
    const tn = useT('nav');
    const [stats, setStats] = useState<Stats | null>(null);
    const [period, setPeriod] = useState('7');
    const [loading, setLoading] = useState(true);

    useEffect(() => {
        let active = true;
        setLoading(true);
        api.get(`/dashboard/stats?period=${period}`)
            .then(res => { if (active) setStats(res.data); })
            .catch(() => { if (active) setStats(null); })
            .finally(() => { if (active) setLoading(false); });
        return () => { active = false; };
    }, [period]);

    return (
        <div className="flex min-h-screen bg-surface-muted">
            <Sidebar />
            <main className="flex-1 p-8 overflow-y-auto">
                <header className="mb-8 flex items-end justify-between flex-wrap gap-4">
                    <div>
                        <h1 className="text-3xl font-bold tracking-tight text-ink">{tn('dashboard')}</h1>
                        <p className="text-sm text-ink-soft mt-1 font-medium">{t('header.subtitle')}</p>
                    </div>
                    <div className="flex gap-1 bg-surface border border-surface-border rounded-xl p-1">
                        {PERIOD_OPTIONS.map(opt => (
                            <button
                                key={opt.value}
                                onClick={() => setPeriod(opt.value)}
                                className={`px-4 py-2 text-xs font-bold rounded-lg transition-all ${
                                    period === opt.value
                                        ? 'bg-brand-500 text-white shadow-sm'
                                        : 'text-ink-soft hover:text-ink hover:bg-surface-muted'
                                }`}
                            >
                                {t(opt.labelKey)}
                            </button>
                        ))}
                    </div>
                </header>

                {loading && !stats ? (
                    <div className="flex items-center justify-center h-64 text-ink-soft">
                        <Loader2 className="w-6 h-6 animate-spin mr-2" /> {tc('status.loading')}
                    </div>
                ) : !stats ? (
                    <div className="rounded-2xl border border-red-200 bg-red-50 p-6 text-red-800 text-sm">
                        {t('status.loadError')}
                    </div>
                ) : (
                    <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
                        <AIHandlingCard stats={stats} />
                        <EscalationsCard stats={stats} />
                        <OpenConversationsCard stats={stats} />
                        <ResponseTimeCard stats={stats} />
                        <DevicesCard stats={stats} />
                        <ToolUsageCard stats={stats} />
                    </div>
                )}
            </main>
        </div>
    );
}

function AIHandlingCard({ stats }: { stats: Stats }) {
    const t = useT('dashboard');
    const { formatNumber } = useI18n();
    const { rate, ai_only_conversations, escalated_conversations, total_conversations } = stats.ai_handling;
    const pct = Math.round(rate * 100);
    const ringColor = pct >= 80 ? 'text-emerald-500' : pct >= 60 ? 'text-amber-500' : 'text-red-500';
    return (
        <div className="lg:col-span-2 bg-surface border border-surface-border rounded-2xl shadow-sm p-8">
            <div className="flex items-center justify-between mb-6">
                <h2 className="text-sm font-bold text-ink-soft uppercase tracking-widest flex items-center gap-2">
                    <Bot className="w-4 h-4" /> {t('aiHandling.title')}
                </h2>
                <span className="text-xs text-ink-soft font-medium">{t('period.lastDays', { days: formatNumber(stats.period_days) })}</span>
            </div>
            <div className="flex items-center gap-8">
                <div className="relative w-32 h-32 flex-shrink-0">
                    <svg viewBox="0 0 100 100" className="w-full h-full -rotate-90">
                        <circle cx="50" cy="50" r="42" fill="none" strokeWidth="10" className="stroke-surface-muted" />
                        {pct > 0 && (
                            <circle
                                cx="50" cy="50" r="42" fill="none" strokeWidth="10" strokeLinecap="round"
                                className={ringColor}
                                stroke="currentColor"
                                strokeDasharray={`${(pct / 100) * 264} 264`}
                            />
                        )}
                    </svg>
                    <div className="absolute inset-0 flex flex-col items-center justify-center">
                        <span className="text-4xl font-bold text-ink tracking-tight">{formatNumber(pct / 100, { style: 'percent' })}</span>
                    </div>
                </div>
                <div className="flex-1 space-y-3 text-sm">
                    <Row icon={<CheckCircle2 className="w-4 h-4 text-emerald-600" />} label={t('aiHandling.handled')} value={formatNumber(ai_only_conversations)} />
                    <Row icon={<AlertTriangle className="w-4 h-4 text-amber-600" />} label={t('aiHandling.escalated')} value={formatNumber(escalated_conversations)} />
                    <Row icon={<MessageSquare className="w-4 h-4 text-ink-soft" />} label={t('aiHandling.total')} value={formatNumber(total_conversations)} />
                    {total_conversations === 0 && (
                        <p className="text-xs text-ink-soft pt-2 border-t border-surface-border">{t('aiHandling.empty')}</p>
                    )}
                </div>
            </div>
        </div>
    );
}

function EscalationsCard({ stats }: { stats: Stats }) {
    const t = useT('dashboard');
    const { formatDate, formatNumber } = useI18n();
    const { count, trend, top_reasons } = stats.escalations;
    const maxTrend = Math.max(1, ...trend.map(day => day.count));
    return (
        <div className="bg-surface border border-surface-border rounded-2xl shadow-sm p-6 flex flex-col">
            <div className="flex items-center justify-between mb-4">
                <h2 className="text-sm font-bold text-ink-soft uppercase tracking-widest flex items-center gap-2">
                    <AlertTriangle className="w-4 h-4" /> {t('escalations.title')}
                </h2>
                <span className="text-2xl font-bold text-ink tracking-tight">{formatNumber(count)}</span>
            </div>
            {trend.length >= 2 && (
                <div className="flex items-end gap-0.5 h-12 mb-4">
                    {trend.map(day => (
                        <div
                            key={day.date}
                            className={`flex-1 rounded-sm transition-colors ${day.count > 0 ? 'bg-brand-500 hover:bg-brand-600' : 'bg-surface-muted'}`}
                            style={{ height: day.count > 0 ? `${Math.max(12, (day.count / maxTrend) * 100)}%` : '4px' }}
                            title={t('escalations.trendTooltip', {
                                count: day.count,
                                shown: formatNumber(day.count),
                                date: formatDate(parseDay(day.date), { day: 'numeric', month: 'short' }) || day.date,
                            })}
                        />
                    ))}
                </div>
            )}
            <div className="space-y-2 flex-1 overflow-y-auto custom-scrollbar pr-1">
                {top_reasons.length === 0 ? (
                    <p className="text-xs text-ink-soft font-medium">{t('escalations.empty')}</p>
                ) : (
                    top_reasons.slice(0, 5).map((r, i) => {
                        const label = reasonLabel(r.reason, t);
                        return (
                            <div key={i} className="flex items-start justify-between gap-3 py-2 border-b border-surface-border last:border-0">
                                <span className="text-xs text-ink leading-snug truncate" title={label}>{label}</span>
                                <span className="text-xs font-bold text-ink-soft flex-shrink-0">{formatNumber(r.count)}</span>
                            </div>
                        );
                    })
                )}
            </div>
        </div>
    );
}

function OpenConversationsCard({ stats }: { stats: Stats }) {
    const t = useT('dashboard');
    const { formatNumber } = useI18n();
    const { total, unread_total, by_channel } = stats.open_conversations;
    return (
        <div className="bg-surface border border-surface-border rounded-2xl shadow-sm p-6">
            <div className="flex items-center justify-between mb-4">
                <h2 className="text-sm font-bold text-ink-soft uppercase tracking-widest flex items-center gap-2">
                    <MessageSquare className="w-4 h-4" /> {t('open.title')}
                </h2>
            </div>
            <div className="flex items-baseline gap-2 mb-4">
                <span className="text-4xl font-bold text-ink tracking-tight">{formatNumber(total)}</span>
                {unread_total > 0 && (
                    <span className="text-sm font-medium text-amber-600">{t('open.unreadTotal', { count: formatNumber(unread_total) })}</span>
                )}
            </div>
            <div className="space-y-2 max-h-48 overflow-y-auto custom-scrollbar pr-1">
                {by_channel.length === 0 ? (
                    <p className="text-xs text-ink-soft font-medium">{t('open.empty')}</p>
                ) : (
                    by_channel.map(c => (
                        <div key={c.channel_id} className="flex items-center justify-between py-2 border-b border-surface-border last:border-0">
                            <span className="text-sm text-ink font-medium truncate">
                                {c.channel_name === DELETED_CHANNEL_NAME ? t('open.deletedChannel') : c.channel_name}
                            </span>
                            <div className="flex items-center gap-2 text-xs">
                                <span className="text-ink font-bold">{formatNumber(c.open)}</span>
                                {c.unread > 0 && <span className="text-amber-600 font-bold">{t('open.unread', { count: formatNumber(c.unread) })}</span>}
                            </div>
                        </div>
                    ))
                )}
            </div>
        </div>
    );
}

function ResponseTimeCard({ stats }: { stats: Stats }) {
    const t = useT('dashboard');
    const { formatNumber } = useI18n();
    const { median_seconds, p90_seconds, sample_size } = stats.response_time;
    return (
        <div className="bg-surface border border-surface-border rounded-2xl shadow-sm p-6">
            <div className="flex items-center justify-between mb-4">
                <h2 className="text-sm font-bold text-ink-soft uppercase tracking-widest flex items-center gap-2">
                    <Clock className="w-4 h-4" /> {t('responseTime.title')}
                </h2>
                <span className="text-xs text-ink-soft font-medium">{t('period.lastDays', { days: formatNumber(stats.period_days) })}</span>
            </div>
            <div className="mb-4">
                <div className="text-xs text-ink-soft font-bold uppercase tracking-widest mb-1">{t('responseTime.median')}</div>
                <div className="text-4xl font-bold text-ink tracking-tight">{formatDuration(median_seconds, t, formatNumber)}</div>
            </div>
            <div className="grid grid-cols-2 gap-4 pt-4 border-t border-surface-border">
                <div>
                    <div className="text-[10px] text-ink-soft font-bold uppercase tracking-widest">{t('responseTime.p90')}</div>
                    <div className="text-lg font-bold text-ink mt-1">{formatDuration(p90_seconds, t, formatNumber)}</div>
                </div>
                <div>
                    <div className="text-[10px] text-ink-soft font-bold uppercase tracking-widest">{t('responseTime.sample')}</div>
                    <div className="text-lg font-bold text-ink mt-1">{formatNumber(sample_size)}</div>
                </div>
            </div>
            {sample_size === 0 && (
                <p className="text-xs text-ink-soft font-medium mt-3 pt-3 border-t border-surface-border">
                    {t('responseTime.empty')}
                </p>
            )}
        </div>
    );
}

function DevicesCard({ stats }: { stats: Stats }) {
    const t = useT('dashboard');
    const { formatNumber, formatRelativeTime } = useI18n();
    const { devices } = stats;
    return (
        <div className="bg-surface border border-surface-border rounded-2xl shadow-sm p-6">
            <div className="flex items-center justify-between mb-4">
                <h2 className="text-sm font-bold text-ink-soft uppercase tracking-widest flex items-center gap-2">
                    <Smartphone className="w-4 h-4" /> {t('devices.title')}
                </h2>
                <span className="text-xs text-ink-soft font-medium">{formatNumber(devices.length)}</span>
            </div>
            <div className="space-y-2 max-h-56 overflow-y-auto custom-scrollbar pr-1">
                {devices.length === 0 ? (
                    <p className="text-xs text-ink-soft font-medium">{t('devices.empty')}</p>
                ) : (
                    devices.map(d => {
                        const isConnected = d.status === 'CONNECTED';
                        return (
                            <div key={d.channel_id} className="flex items-center justify-between py-2 border-b border-surface-border last:border-0">
                                <div className="min-w-0 flex-1">
                                    <div className="flex items-center gap-2">
                                        <span className={`w-2 h-2 rounded-full ${isConnected ? 'bg-emerald-500' : 'bg-red-500'}`} />
                                        <span className="text-sm text-ink font-medium truncate">{d.name}</span>
                                    </div>
                                    <div className="text-[10px] text-ink-soft font-medium ml-4 mt-0.5">
                                        {d.last_activity_at
                                            // Long style on purpose: narrow gives "selumbari" and "mgg lalu"
                                            // in Indonesian and "last wk." in English. An unparseable
                                            // timestamp falls back to the raw value, as before.
                                            ? t('devices.lastSeen', { time: formatRelativeTime(d.last_activity_at) || d.last_activity_at })
                                            : t('devices.noActivity')}
                                    </div>
                                </div>
                            </div>
                        );
                    })
                )}
            </div>
        </div>
    );
}

function ToolUsageCard({ stats }: { stats: Stats }) {
    const t = useT('dashboard');
    const { formatNumber } = useI18n();
    const { tool_usage } = stats;
    const max = Math.max(1, ...tool_usage.map(tool => tool.count));
    return (
        <div className="lg:col-span-3 bg-surface border border-surface-border rounded-2xl shadow-sm p-6">
            <div className="flex items-center justify-between mb-4">
                <h2 className="text-sm font-bold text-ink-soft uppercase tracking-widest flex items-center gap-2">
                    <Wrench className="w-4 h-4" /> {t('tools.title')}
                </h2>
                <span className="text-xs text-ink-soft font-medium">{t('period.lastDays', { days: formatNumber(stats.period_days) })}</span>
            </div>
            {tool_usage.length === 0 ? (
                <div className="text-center py-8 text-ink-soft">
                    <Wrench className="w-10 h-10 mx-auto mb-2 opacity-30" />
                    <p className="text-sm font-medium">{t('tools.emptyTitle')}</p>
                    <p className="text-xs mt-1">{t('tools.emptyHint')}</p>
                </div>
            ) : (
                <div className="space-y-2">
                    {tool_usage.map(tool => {
                        const nameKey = TOOL_KEY.get(tool.tool_name);
                        return (
                            <div key={tool.tool_name} className="flex items-center gap-4">
                                <span className="text-sm text-ink font-medium font-mono w-44 truncate flex-shrink-0">{nameKey ? t(nameKey) : tool.tool_name}</span>
                                <div className="flex-1 h-7 bg-surface-muted rounded-lg overflow-hidden flex">
                                    <div
                                        className="bg-emerald-500/70"
                                        style={{ width: `${(tool.succeeded / max) * 100}%` }}
                                        title={t('tools.succeeded', { count: formatNumber(tool.succeeded) })}
                                    />
                                    <div
                                        className="bg-red-500/70"
                                        style={{ width: `${(tool.failed / max) * 100}%` }}
                                        title={t('tools.failed', { count: formatNumber(tool.failed) })}
                                    />
                                </div>
                                <span className="text-sm font-bold text-ink w-12 text-right flex-shrink-0">{formatNumber(tool.count)}</span>
                                {tool.failed > 0 && (
                                    <span className="text-xs text-red-600 font-bold flex items-center gap-1 w-16 flex-shrink-0">
                                        <XCircle className="w-3 h-3" /> {formatNumber(tool.failed)}
                                    </span>
                                )}
                            </div>
                        );
                    })}
                </div>
            )}
        </div>
    );
}

function Row({ icon, label, value }: { icon: React.ReactNode; label: string; value: string }) {
    return (
        <div className="flex items-center justify-between">
            <span className="text-ink-soft flex items-center gap-2 font-medium">{icon}{label}</span>
            <span className="font-bold text-ink">{value}</span>
        </div>
    );
}

function reasonLabel(raw: string, t: Translator<'dashboard'>): string {
    const key = REASON_KEY.get(raw);
    if (key) return t(key);
    return raw.replace(REASON_MODE_PREFIX, '') || raw;
}

// Trend dates arrive as 'YYYY-MM-DD'. Build a local date so the label does not
// shift to the previous day west of UTC.
function parseDay(ymd: string): Date {
    const [y, m, d] = ymd.split('-').map(Number);
    return new Date(y, m - 1, d);
}

function formatDuration(secs: number, t: Translator<'dashboard'>, formatNumber: Formatters['formatNumber']): string {
    if (!secs || secs <= 0) return '—';
    const oneDecimal = { minimumFractionDigits: 1, maximumFractionDigits: 1 };
    if (secs < 1) return t('duration.milliseconds', { value: formatNumber(secs * 1000, { maximumFractionDigits: 0 }) });
    if (secs < 60) return t('duration.seconds', { value: formatNumber(secs, oneDecimal) });
    if (secs < 3600) return t('duration.minutes', { value: formatNumber(secs / 60, oneDecimal) });
    return t('duration.hours', { value: formatNumber(secs / 3600, oneDecimal) });
}

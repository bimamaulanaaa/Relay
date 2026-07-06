'use client';

import { useEffect, useState } from 'react';
import Sidebar from '@/components/Sidebar';
import api from '@/lib/api';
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

const PERIOD_OPTIONS = [
    { value: '1', label: '24h' },
    { value: '7', label: '7d' },
    { value: '30', label: '30d' },
    { value: '90', label: '90d' },
];

export default function Dashboard() {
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
                        <h1 className="text-3xl font-bold tracking-tight text-ink">Dashboard</h1>
                        <p className="text-sm text-ink-soft mt-1 font-medium">How your AI is performing — handoffs, response time, and tool use.</p>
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
                                {opt.label}
                            </button>
                        ))}
                    </div>
                </header>

                {loading && !stats ? (
                    <div className="flex items-center justify-center h-64 text-ink-soft">
                        <Loader2 className="w-6 h-6 animate-spin mr-2" /> Loading…
                    </div>
                ) : !stats ? (
                    <div className="rounded-2xl border border-red-200 bg-red-50 p-6 text-red-800 text-sm">
                        Failed to load dashboard. Check that the API is reachable and the tenant schema has been migrated to include the <code>escalations</code> and <code>tool_calls</code> tables.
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
    const { rate, ai_only_conversations, escalated_conversations, total_conversations } = stats.ai_handling;
    const pct = Math.round(rate * 100);
    const ringColor = pct >= 80 ? 'text-emerald-500' : pct >= 60 ? 'text-amber-500' : 'text-red-500';
    return (
        <div className="lg:col-span-2 bg-surface border border-surface-border rounded-2xl shadow-sm p-8">
            <div className="flex items-center justify-between mb-6">
                <h2 className="text-sm font-bold text-ink-soft uppercase tracking-widest flex items-center gap-2">
                    <Bot className="w-4 h-4" /> AI Handling Rate
                </h2>
                <span className="text-xs text-ink-soft font-medium">last {stats.period_days}d</span>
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
                        <span className="text-4xl font-bold text-ink tracking-tight">{pct}%</span>
                    </div>
                </div>
                <div className="flex-1 space-y-3 text-sm">
                    <Row icon={<CheckCircle2 className="w-4 h-4 text-emerald-600" />} label="AI handled" value={ai_only_conversations} />
                    <Row icon={<AlertTriangle className="w-4 h-4 text-amber-600" />} label="Escalated" value={escalated_conversations} />
                    <Row icon={<MessageSquare className="w-4 h-4 text-ink-soft" />} label="Total conversations" value={total_conversations} />
                    {total_conversations === 0 && (
                        <p className="text-xs text-ink-soft pt-2 border-t border-surface-border">No conversations yet in this period.</p>
                    )}
                </div>
            </div>
        </div>
    );
}

function EscalationsCard({ stats }: { stats: Stats }) {
    const { count, trend, top_reasons } = stats.escalations;
    const maxTrend = Math.max(1, ...trend.map(t => t.count));
    return (
        <div className="bg-surface border border-surface-border rounded-2xl shadow-sm p-6 flex flex-col">
            <div className="flex items-center justify-between mb-4">
                <h2 className="text-sm font-bold text-ink-soft uppercase tracking-widest flex items-center gap-2">
                    <AlertTriangle className="w-4 h-4" /> Escalations
                </h2>
                <span className="text-2xl font-bold text-ink tracking-tight">{count}</span>
            </div>
            {trend.length >= 2 && (
                <div className="flex items-end gap-0.5 h-12 mb-4">
                    {trend.map(t => (
                        <div
                            key={t.date}
                            className={`flex-1 rounded-sm transition-colors ${t.count > 0 ? 'bg-brand-500 hover:bg-brand-600' : 'bg-surface-muted'}`}
                            style={{ height: t.count > 0 ? `${Math.max(12, (t.count / maxTrend) * 100)}%` : '4px' }}
                            title={`${t.date}: ${t.count}`}
                        />
                    ))}
                </div>
            )}
            <div className="space-y-2 flex-1 overflow-y-auto custom-scrollbar pr-1">
                {top_reasons.length === 0 ? (
                    <p className="text-xs text-ink-soft font-medium">No escalations yet.</p>
                ) : (
                    top_reasons.slice(0, 5).map((r, i) => (
                        <div key={i} className="flex items-start justify-between gap-3 py-2 border-b border-surface-border last:border-0">
                            <span className="text-xs text-ink leading-snug truncate" title={r.reason}>{r.reason}</span>
                            <span className="text-xs font-bold text-ink-soft flex-shrink-0">{r.count}</span>
                        </div>
                    ))
                )}
            </div>
        </div>
    );
}

function OpenConversationsCard({ stats }: { stats: Stats }) {
    const { total, unread_total, by_channel } = stats.open_conversations;
    return (
        <div className="bg-surface border border-surface-border rounded-2xl shadow-sm p-6">
            <div className="flex items-center justify-between mb-4">
                <h2 className="text-sm font-bold text-ink-soft uppercase tracking-widest flex items-center gap-2">
                    <MessageSquare className="w-4 h-4" /> Open Conversations
                </h2>
            </div>
            <div className="flex items-baseline gap-2 mb-4">
                <span className="text-4xl font-bold text-ink tracking-tight">{total}</span>
                {unread_total > 0 && (
                    <span className="text-sm font-medium text-amber-600">({unread_total} unread)</span>
                )}
            </div>
            <div className="space-y-2 max-h-48 overflow-y-auto custom-scrollbar pr-1">
                {by_channel.length === 0 ? (
                    <p className="text-xs text-ink-soft font-medium">All quiet — no open conversations.</p>
                ) : (
                    by_channel.map(c => (
                        <div key={c.channel_id} className="flex items-center justify-between py-2 border-b border-surface-border last:border-0">
                            <span className="text-sm text-ink font-medium truncate">{c.channel_name}</span>
                            <div className="flex items-center gap-2 text-xs">
                                <span className="text-ink font-bold">{c.open}</span>
                                {c.unread > 0 && <span className="text-amber-600 font-bold">{c.unread} unread</span>}
                            </div>
                        </div>
                    ))
                )}
            </div>
        </div>
    );
}

function ResponseTimeCard({ stats }: { stats: Stats }) {
    const { median_seconds, p90_seconds, sample_size } = stats.response_time;
    return (
        <div className="bg-surface border border-surface-border rounded-2xl shadow-sm p-6">
            <div className="flex items-center justify-between mb-4">
                <h2 className="text-sm font-bold text-ink-soft uppercase tracking-widest flex items-center gap-2">
                    <Clock className="w-4 h-4" /> AI Response Time
                </h2>
                <span className="text-xs text-ink-soft font-medium">last {stats.period_days}d</span>
            </div>
            <div className="mb-4">
                <div className="text-xs text-ink-soft font-bold uppercase tracking-widest mb-1">Median</div>
                <div className="text-4xl font-bold text-ink tracking-tight">{formatDuration(median_seconds)}</div>
            </div>
            <div className="grid grid-cols-2 gap-4 pt-4 border-t border-surface-border">
                <div>
                    <div className="text-[10px] text-ink-soft font-bold uppercase tracking-widest">P90</div>
                    <div className="text-lg font-bold text-ink mt-1">{formatDuration(p90_seconds)}</div>
                </div>
                <div>
                    <div className="text-[10px] text-ink-soft font-bold uppercase tracking-widest">Sample</div>
                    <div className="text-lg font-bold text-ink mt-1">{sample_size}</div>
                </div>
            </div>
            {sample_size === 0 && (
                <p className="text-xs text-ink-soft font-medium mt-3 pt-3 border-t border-surface-border">
                    No AI replies recorded yet. Median appears after the first reply.
                </p>
            )}
        </div>
    );
}

function DevicesCard({ stats }: { stats: Stats }) {
    const { devices } = stats;
    return (
        <div className="bg-surface border border-surface-border rounded-2xl shadow-sm p-6">
            <div className="flex items-center justify-between mb-4">
                <h2 className="text-sm font-bold text-ink-soft uppercase tracking-widest flex items-center gap-2">
                    <Smartphone className="w-4 h-4" /> WhatsApp Devices
                </h2>
                <span className="text-xs text-ink-soft font-medium">{devices.length}</span>
            </div>
            <div className="space-y-2 max-h-56 overflow-y-auto custom-scrollbar pr-1">
                {devices.length === 0 ? (
                    <p className="text-xs text-ink-soft font-medium">No channels configured.</p>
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
                                        {d.last_activity_at ? `last seen ${formatRelative(d.last_activity_at)}` : 'no activity yet'}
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
    const { tool_usage } = stats;
    const max = Math.max(1, ...tool_usage.map(t => t.count));
    return (
        <div className="lg:col-span-3 bg-surface border border-surface-border rounded-2xl shadow-sm p-6">
            <div className="flex items-center justify-between mb-4">
                <h2 className="text-sm font-bold text-ink-soft uppercase tracking-widest flex items-center gap-2">
                    <Wrench className="w-4 h-4" /> Tool Usage
                </h2>
                <span className="text-xs text-ink-soft font-medium">last {stats.period_days}d</span>
            </div>
            {tool_usage.length === 0 ? (
                <div className="text-center py-8 text-ink-soft">
                    <Wrench className="w-10 h-10 mx-auto mb-2 opacity-30" />
                    <p className="text-sm font-medium">No tool calls recorded yet.</p>
                    <p className="text-xs mt-1">Tools (send_image, integrations, ask_other_agent) appear here when the AI uses them.</p>
                </div>
            ) : (
                <div className="space-y-2">
                    {tool_usage.map(t => (
                        <div key={t.tool_name} className="flex items-center gap-4">
                            <span className="text-sm text-ink font-medium font-mono w-44 truncate flex-shrink-0">{t.tool_name}</span>
                            <div className="flex-1 h-7 bg-surface-muted rounded-lg overflow-hidden flex">
                                <div
                                    className="bg-emerald-500/70"
                                    style={{ width: `${(t.succeeded / max) * 100}%` }}
                                    title={`${t.succeeded} succeeded`}
                                />
                                <div
                                    className="bg-red-500/70"
                                    style={{ width: `${(t.failed / max) * 100}%` }}
                                    title={`${t.failed} failed`}
                                />
                            </div>
                            <span className="text-sm font-bold text-ink w-12 text-right flex-shrink-0">{t.count}</span>
                            {t.failed > 0 && (
                                <span className="text-xs text-red-600 font-bold flex items-center gap-1 w-16 flex-shrink-0">
                                    <XCircle className="w-3 h-3" /> {t.failed}
                                </span>
                            )}
                        </div>
                    ))}
                </div>
            )}
        </div>
    );
}

function Row({ icon, label, value }: { icon: React.ReactNode; label: string; value: number }) {
    return (
        <div className="flex items-center justify-between">
            <span className="text-ink-soft flex items-center gap-2 font-medium">{icon}{label}</span>
            <span className="font-bold text-ink">{value}</span>
        </div>
    );
}

function formatDuration(secs: number): string {
    if (!secs || secs <= 0) return '—';
    if (secs < 1) return `${(secs * 1000).toFixed(0)}ms`;
    if (secs < 60) return `${secs.toFixed(1)}s`;
    if (secs < 3600) return `${(secs / 60).toFixed(1)}m`;
    return `${(secs / 3600).toFixed(1)}h`;
}

function formatRelative(iso: string): string {
    const then = new Date(iso).getTime();
    if (!then) return iso;
    const diff = (Date.now() - then) / 1000;
    if (diff < 60) return 'just now';
    if (diff < 3600) return `${Math.floor(diff / 60)}m ago`;
    if (diff < 86400) return `${Math.floor(diff / 3600)}h ago`;
    return `${Math.floor(diff / 86400)}d ago`;
}

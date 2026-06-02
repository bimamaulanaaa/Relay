'use client';

import { useEffect, useState } from 'react';
import Sidebar from '@/components/Sidebar';
import api from '@/lib/api';
import { MessageSquare, Users, Clock, TrendingUp, BarChart2, Zap } from 'lucide-react';

const DAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
const HOURS = Array.from({ length: 24 }, (_, i) => i);
const CHANNEL_COLORS: Record<string, string> = {
    WHATSAPP_UNOFFICIAL: '#25D366',
    INSTAGRAM: '#E1306C',
    WHATSAPP: '#128C7E',
};

export default function Dashboard() {
    const [stats, setStats] = useState<any>(null);
    const [period, setPeriod] = useState('7');
    const [loading, setLoading] = useState(true);

    useEffect(() => {
        fetchStats();
    }, [period]);

    const fetchStats = async () => {
        setLoading(true);
        try {
            const res = await api.get(`/dashboard/stats?period=${period}`);
            setStats(res.data);
        } catch {
            setStats(null);
        } finally {
            setLoading(false);
        }
    };

    const frtFormatted = () => {
        if (!stats) return '--';
        const secs = stats.avg_response_seconds;
        if (secs < 60) return `${Math.round(secs)}s`;
        if (secs < 3600) return `${Math.round(secs / 60)}m`;
        return `${(secs / 3600).toFixed(1)}h`;
    };

    const maxPeak = stats?.peak_hours?.reduce((m: number, h: any) => Math.max(m, h.count), 1) || 1;

    const getHeatColor = (count: number) => {
        const intensity = count / maxPeak;
        if (intensity === 0) return '#eef2f7';
        if (intensity < 0.25) return 'rgba(59, 148, 246, 0.2)';
        if (intensity < 0.5) return 'rgba(59, 148, 246, 0.45)';
        if (intensity < 0.75) return 'rgba(59, 148, 246, 0.7)';
        return '#3b94f6';
    };

    const peakGrid: Record<string, number> = {};
    stats?.peak_hours?.forEach((h: any) => {
        peakGrid[`${h.weekday}-${h.hour}`] = h.count;
    });

    const maxDailyChat = stats?.daily_chats?.reduce((m: number, d: any) => Math.max(m, d.count), 0) || 1;

    return (
        <div className="flex h-screen bg-surface-muted text-ink">
            <Sidebar />
            <div className="flex-1 flex flex-col overflow-hidden">
                {/* Header */}
                <div className="bg-surface/80 backdrop-blur-xl border-b border-surface-border px-8 py-6 flex items-center justify-between z-10 sticky top-0">
                    <div>
                        <h1 className="text-3xl font-bold text-ink tracking-tight">Dashboard</h1>
                        <p className="text-sm text-ink-soft mt-1 font-medium">Analytics & Performance Overview</p>
                    </div>
                    <div className="flex items-center gap-3 bg-surface-muted p-1.5 rounded-xl border border-surface-border">
                        <span className="text-xs font-bold text-ink-soft uppercase tracking-widest pl-3 pr-1">Period</span>
                        {['7', '14', '30'].map(p => (
                            <button
                                key={p}
                                onClick={() => setPeriod(p)}
                                className={`px-4 py-2 rounded-lg text-sm font-bold transition-all active:scale-95 ${period === p ? 'bg-brand-600 text-white shadow-lg shadow-brand-500/30' : 'text-ink-soft hover:text-ink hover:bg-surface-muted'
                                    }`}
                            >
                                {p}d
                            </button>
                        ))}
                    </div>
                </div>

                <div className="flex-1 overflow-y-auto p-8 custom-scrollbar">
                    {loading ? (
                        <div className="flex items-center justify-center h-64">
                            <div className="animate-spin h-8 w-8 border-4 border-brand-600 border-t-transparent rounded-full" />
                        </div>
                    ) : (
                        <div className="space-y-6">
                            {/* KPI Cards */}
                            <div className="grid grid-cols-4 gap-6">
                                <KpiCard
                                    icon={<MessageSquare className="w-5 h-5" />}
                                    label="Total Chat Masuk"
                                    value={stats?.total_conversations ?? 0}
                                    color="blue"
                                    sub={`Last ${period} days`}
                                />
                                <KpiCard
                                    icon={<Users className="w-5 h-5" />}
                                    label="Jumlah Customer"
                                    value={stats?.total_customers ?? 0}
                                    color="emerald"
                                    sub="Unique contacts"
                                />
                                <KpiCard
                                    icon={<Clock className="w-5 h-5" />}
                                    label="First Response Time"
                                    value={frtFormatted()}
                                    color="purple"
                                    sub="Avg. initial reply"
                                    isString
                                />
                                <KpiCard
                                    icon={<Zap className="w-5 h-5" />}
                                    label="Active Channels"
                                    value={stats?.channel_distribution?.length ?? 0}
                                    color="amber"
                                    sub="Connected integrations"
                                />
                            </div>

                            {/* Bottom row */}
                            <div className="grid grid-cols-3 gap-6">
                                {/* Daily Chat Volume */}
                                <div className="col-span-2 bg-surface rounded-3xl border border-surface-border shadow-soft p-8">
                                    <div className="flex items-center gap-3 mb-6">
                                        <div className="p-2 bg-brand-500/10 text-brand-600 rounded-lg ring-1 ring-brand-500/20 shadow-inner">
                                            <TrendingUp className="w-5 h-5" />
                                        </div>
                                        <h2 className="text-lg font-bold text-ink tracking-tight">Chat Masuk per Hari</h2>
                                    </div>
                                    {!stats?.daily_chats?.length ? (
                                        <div className="flex items-center justify-center h-48 text-ink-soft text-sm font-bold tracking-widest uppercase">Belum ada data</div>
                                    ) : (
                                        <div className="flex items-end gap-3 h-48">
                                            {stats.daily_chats.map((d: any) => (
                                                <div key={d.date} className="flex-1 flex flex-col items-center gap-2 group">
                                                    <span className="text-xs font-bold text-ink-soft opacity-0 group-hover:opacity-100 transition-opacity">{d.count}</span>
                                                    <div
                                                        className="w-full bg-brand-600 hover:bg-brand-400 rounded-t-lg transition-all shadow-lg shadow-brand-500/30"
                                                        style={{ height: `${Math.max(8, (d.count / maxDailyChat) * 160)}px` }}
                                                    />
                                                    <span className="text-[10px] font-bold text-ink-soft rotate-[-45deg] origin-top-right whitespace-nowrap mt-2">
                                                        {d.date.slice(5)}
                                                    </span>
                                                </div>
                                            ))}
                                        </div>
                                    )}
                                </div>

                                {/* Channel Distribution */}
                                <div className="bg-surface rounded-3xl border border-surface-border shadow-soft p-8">
                                    <div className="flex items-center gap-3 mb-6">
                                        <div className="p-2 bg-brand-500/10 text-brand-600 rounded-lg ring-1 ring-brand-500/20 shadow-inner">
                                            <BarChart2 className="w-5 h-5" />
                                        </div>
                                        <h2 className="text-lg font-bold text-ink tracking-tight">Distribution</h2>
                                    </div>
                                    {!stats?.channel_distribution?.length ? (
                                        <div className="flex items-center justify-center h-40 text-ink-soft text-sm font-bold tracking-widest uppercase">No channels yet</div>
                                    ) : (
                                        <div className="space-y-6">
                                            {stats.channel_distribution.map((ch: any) => {
                                                const total = stats.channel_distribution.reduce((s: number, c: any) => s + c.count, 0);
                                                const pct = total ? Math.round((ch.count / total) * 100) : 0;
                                                const color = CHANNEL_COLORS[ch.type] || '#3b94f6';
                                                return (
                                                    <div key={ch.type}>
                                                        <div className="flex justify-between text-sm mb-2">
                                                            <span className="font-bold text-ink">
                                                                {ch.type === 'WHATSAPP_UNOFFICIAL' ? 'WhatsApp' : ch.type === 'INSTAGRAM' ? 'Instagram' : ch.type}
                                                            </span>
                                                            <span className="text-ink-soft font-bold">{ch.count} ({pct}%)</span>
                                                        </div>
                                                        <div className="h-2.5 bg-surface-muted rounded-full overflow-hidden border border-surface-border">
                                                            <div className="h-full rounded-full" style={{ width: `${pct}%`, backgroundColor: color, boxShadow: `0 0 10px ${color}80` }} />
                                                        </div>
                                                    </div>
                                                );
                                            })}
                                        </div>
                                    )}
                                </div>
                            </div>

                            {/* Peak Hours Heatmap */}
                            <div className="bg-surface rounded-3xl border border-surface-border shadow-soft p-8">
                                <div className="flex items-center gap-3 mb-6">
                                    <div className="p-2 bg-brand-500/10 text-brand-600 rounded-lg ring-1 ring-brand-500/20 shadow-inner">
                                        <TrendingUp className="w-5 h-5" />
                                    </div>
                                    <h2 className="text-lg font-bold text-ink tracking-tight">Peak Hours Heatmap</h2>
                                    <span className="text-xs font-bold text-ink-soft ml-2 uppercase tracking-widest">— Incoming messages</span>
                                </div>

                                <div className="overflow-x-auto custom-scrollbar pb-4">
                                    <table className="w-full text-xs">
                                        <thead>
                                            <tr>
                                                <th className="text-left pr-4 text-ink-soft font-bold uppercase tracking-wider w-12 pb-4" />
                                                {HOURS.map(h => (
                                                    <th key={h} className="text-center text-ink-soft font-bold pb-4 min-w-[32px]">
                                                        {h}
                                                    </th>
                                                ))}
                                            </tr>
                                        </thead>
                                        <tbody>
                                            {DAYS.map((day, dayIdx) => (
                                                <tr key={day}>
                                                    <td className="pr-4 text-ink-soft font-bold py-1">{day}</td>
                                                    {HOURS.map(hour => {
                                                        const count = peakGrid[`${dayIdx}-${hour}`] || 0;
                                                        return (
                                                            <td key={hour} className="py-1 px-1">
                                                                <div
                                                                    className="rounded-md w-full aspect-square min-h-[24px] cursor-default ring-1 ring-surface-border transition-transform hover:scale-110 relative group"
                                                                    style={{ backgroundColor: getHeatColor(count) }}
                                                                >
                                                                    <div className="absolute inset-0 bg-surface opacity-0 group-hover:opacity-20 rounded-md transition-opacity" />
                                                                    <div className="opacity-0 group-hover:opacity-100 absolute bottom-full left-1/2 -translate-x-1/2 mb-2 bg-surface-muted text-ink text-[10px] font-bold py-1 px-2 rounded-lg border border-surface-border whitespace-nowrap pointer-events-none z-50">
                                                                        {count} msgs
                                                                    </div>
                                                                </div>
                                                            </td>
                                                        );
                                                    })}
                                                </tr>
                                            ))}
                                        </tbody>
                                    </table>
                                    <div className="flex items-center gap-3 mt-6 justify-end">
                                        <span className="text-[10px] font-bold text-ink-soft uppercase tracking-widest">Less</span>
                                        {['#eef2f7', 'rgba(59, 148, 246, 0.2)', 'rgba(59, 148, 246, 0.45)', 'rgba(59, 148, 246, 0.7)', '#3b94f6'].map(c => (
                                            <div key={c} className="w-5 h-5 rounded-md ring-1 ring-surface-border" style={{ backgroundColor: c }} />
                                        ))}
                                        <span className="text-[10px] font-bold text-ink-soft uppercase tracking-widest">More</span>
                                    </div>
                                </div>
                            </div>
                        </div>
                    )}
                </div>
            </div>
        </div>
    );
}

function KpiCard({ icon, label, value, color, sub, isString }: {
    icon: React.ReactNode; label: string; value: any; color: string; sub: string; isString?: boolean;
}) {
    const colors: Record<string, string> = {
        blue: 'bg-blue-50 text-blue-600 ring-blue-100',
        emerald: 'bg-emerald-50 text-emerald-600 ring-emerald-100',
        purple: 'bg-brand-50 text-brand-600 ring-brand-100',
        amber: 'bg-amber-50 text-amber-600 ring-amber-100',
    };
    return (
        <div className="bg-surface rounded-3xl border border-surface-border shadow-soft p-8 hover:border-brand-500/30 transition-colors group">
            <div className={`inline-flex p-3 rounded-2xl ${colors[color]} ring-1 shadow-inner mb-6 transition-transform group-hover:scale-110`}>{icon}</div>
            <div className="text-4xl font-bold text-ink tracking-tight">{isString ? value : value.toLocaleString()}</div>
            <div className="text-sm font-bold text-ink-soft mt-2 uppercase tracking-widest">{label}</div>
            <div className="text-[10px] text-ink-soft mt-1 font-bold">{sub}</div>
        </div>
    );
}

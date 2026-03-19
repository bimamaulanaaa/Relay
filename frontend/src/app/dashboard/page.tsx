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
        if (intensity === 0) return '#f3f4f6';
        if (intensity < 0.25) return '#dbeafe';
        if (intensity < 0.5) return '#93c5fd';
        if (intensity < 0.75) return '#3b82f6';
        return '#1d4ed8';
    };

    const peakGrid: Record<string, number> = {};
    stats?.peak_hours?.forEach((h: any) => {
        peakGrid[`${h.weekday}-${h.hour}`] = h.count;
    });

    const maxDailyChat = stats?.daily_chats?.reduce((m: number, d: any) => Math.max(m, d.count), 0) || 1;

    return (
        <div className="flex h-screen bg-gray-50">
            <Sidebar />
            <div className="flex-1 flex flex-col overflow-hidden">
                {/* Header */}
                <div className="bg-white border-b px-8 py-5 flex items-center justify-between">
                    <div>
                        <h1 className="text-2xl font-bold text-gray-900">Dashboard</h1>
                        <p className="text-sm text-gray-500 mt-0.5">Analytics & Performance Overview</p>
                    </div>
                    <div className="flex items-center gap-2">
                        <span className="text-sm text-gray-500">Period:</span>
                        {['7', '14', '30'].map(p => (
                            <button
                                key={p}
                                onClick={() => setPeriod(p)}
                                className={`px-3 py-1.5 rounded-lg text-sm font-medium transition-colors ${period === p ? 'bg-blue-600 text-white' : 'bg-gray-100 text-gray-600 hover:bg-gray-200'
                                    }`}
                            >
                                {p}d
                            </button>
                        ))}
                    </div>
                </div>

                <div className="flex-1 overflow-y-auto p-8">
                    {loading ? (
                        <div className="flex items-center justify-center h-64">
                            <div className="animate-spin h-8 w-8 border-4 border-blue-600 border-t-transparent rounded-full" />
                        </div>
                    ) : (
                        <div className="space-y-6">
                            {/* KPI Cards */}
                            <div className="grid grid-cols-4 gap-4">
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
                                <div className="col-span-2 bg-white rounded-2xl border border-gray-100 shadow-sm p-6">
                                    <div className="flex items-center gap-2 mb-5">
                                        <TrendingUp className="w-4 h-4 text-blue-600" />
                                        <h2 className="font-semibold text-gray-800">Chat Masuk per Hari</h2>
                                    </div>
                                    {!stats?.daily_chats?.length ? (
                                        <div className="flex items-center justify-center h-40 text-gray-400 text-sm">Belum ada data</div>
                                    ) : (
                                        <div className="flex items-end gap-2 h-40">
                                            {stats.daily_chats.map((d: any) => (
                                                <div key={d.date} className="flex-1 flex flex-col items-center gap-1">
                                                    <span className="text-xs text-gray-500">{d.count}</span>
                                                    <div
                                                        className="w-full bg-blue-500 rounded-t-md transition-all"
                                                        style={{ height: `${Math.max(4, (d.count / maxDailyChat) * 130)}px` }}
                                                    />
                                                    <span className="text-xs text-gray-400 rotate-[-35deg] origin-top-right whitespace-nowrap">
                                                        {d.date.slice(5)}
                                                    </span>
                                                </div>
                                            ))}
                                        </div>
                                    )}
                                </div>

                                {/* Channel Distribution */}
                                <div className="bg-white rounded-2xl border border-gray-100 shadow-sm p-6">
                                    <div className="flex items-center gap-2 mb-5">
                                        <BarChart2 className="w-4 h-4 text-blue-600" />
                                        <h2 className="font-semibold text-gray-800">Channel Distribution</h2>
                                    </div>
                                    {!stats?.channel_distribution?.length ? (
                                        <div className="flex items-center justify-center h-40 text-gray-400 text-sm">No channels yet</div>
                                    ) : (
                                        <div className="space-y-4">
                                            {stats.channel_distribution.map((ch: any) => {
                                                const total = stats.channel_distribution.reduce((s: number, c: any) => s + c.count, 0);
                                                const pct = total ? Math.round((ch.count / total) * 100) : 0;
                                                const color = CHANNEL_COLORS[ch.type] || '#6366f1';
                                                return (
                                                    <div key={ch.type}>
                                                        <div className="flex justify-between text-sm mb-1">
                                                            <span className="font-medium text-gray-700">
                                                                {ch.type === 'WHATSAPP_UNOFFICIAL' ? 'WhatsApp' : ch.type === 'INSTAGRAM' ? 'Instagram' : ch.type}
                                                            </span>
                                                            <span className="text-gray-500">{ch.count} ({pct}%)</span>
                                                        </div>
                                                        <div className="h-2 bg-gray-100 rounded-full overflow-hidden">
                                                            <div className="h-full rounded-full" style={{ width: `${pct}%`, backgroundColor: color }} />
                                                        </div>
                                                    </div>
                                                );
                                            })}
                                        </div>
                                    )}
                                </div>
                            </div>

                            {/* Peak Hours Heatmap */}
                            <div className="bg-white rounded-2xl border border-gray-100 shadow-sm p-6">
                                <div className="flex items-center gap-2 mb-5">
                                    <TrendingUp className="w-4 h-4 text-blue-600" />
                                    <h2 className="font-semibold text-gray-800">Peak Hours Heatmap</h2>
                                    <span className="text-xs text-gray-400 ml-1">— Incoming messages by hour & day</span>
                                </div>

                                <div className="overflow-x-auto">
                                    <table className="w-full text-xs">
                                        <thead>
                                            <tr>
                                                <th className="text-left pr-3 text-gray-400 font-medium w-10" />
                                                {HOURS.map(h => (
                                                    <th key={h} className="text-center text-gray-400 font-medium pb-2 min-w-[28px]">
                                                        {h}
                                                    </th>
                                                ))}
                                            </tr>
                                        </thead>
                                        <tbody>
                                            {DAYS.map((day, dayIdx) => (
                                                <tr key={day}>
                                                    <td className="pr-3 text-gray-500 font-medium py-0.5">{day}</td>
                                                    {HOURS.map(hour => {
                                                        const count = peakGrid[`${dayIdx}-${hour}`] || 0;
                                                        return (
                                                            <td key={hour} className="py-0.5 px-0.5">
                                                                <div
                                                                    className="rounded w-full aspect-square min-h-[20px] cursor-default"
                                                                    style={{ backgroundColor: getHeatColor(count) }}
                                                                    title={`${day} ${hour}:00 — ${count} messages`}
                                                                />
                                                            </td>
                                                        );
                                                    })}
                                                </tr>
                                            ))}
                                        </tbody>
                                    </table>
                                    <div className="flex items-center gap-2 mt-3 justify-end">
                                        <span className="text-xs text-gray-400">Less</span>
                                        {['#f3f4f6', '#dbeafe', '#93c5fd', '#3b82f6', '#1d4ed8'].map(c => (
                                            <div key={c} className="w-4 h-4 rounded" style={{ backgroundColor: c }} />
                                        ))}
                                        <span className="text-xs text-gray-400">More</span>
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
        blue: 'bg-blue-50 text-blue-600',
        emerald: 'bg-emerald-50 text-emerald-600',
        purple: 'bg-purple-50 text-purple-600',
        amber: 'bg-amber-50 text-amber-600',
    };
    return (
        <div className="bg-white rounded-2xl border border-gray-100 shadow-sm p-6">
            <div className={`inline-flex p-2 rounded-xl ${colors[color]} mb-4`}>{icon}</div>
            <div className="text-3xl font-bold text-gray-900">{isString ? value : value.toLocaleString()}</div>
            <div className="text-sm font-medium text-gray-600 mt-1">{label}</div>
            <div className="text-xs text-gray-400 mt-0.5">{sub}</div>
        </div>
    );
}

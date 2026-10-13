'use client';

import { useEffect, useState, type ReactNode } from 'react';
import Link from 'next/link';
import Sidebar from '@/components/Sidebar';
import api from '@/lib/api';
import { useI18n, useT } from '@/lib/i18n/client';
import type { Formatters, TKey, Translator } from '@/lib/i18n/types';
import {
    Badge, Card, CardBody, CardHeader, EmptyState, Notice, PageHeader, SegmentedControl, Skeleton, Spinner, StatusDot,
    buttonClasses,
} from '@/components/ui';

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
        <div className="flex h-screen bg-surface-muted">
            <Sidebar />
            <main className="min-w-0 flex-1 overflow-y-auto">
                <div className="mx-auto max-w-6xl px-4 py-6 sm:px-6">
                    <PageHeader
                        title={tn('dashboard')}
                        description={t('header.subtitle')}
                        actions={
                            <>
                                {/* Refetch after a period change: keep the old numbers on screen. */}
                                {loading && stats && <Spinner label={tc('status.loading')} />}
                                <SegmentedControl
                                    aria-label={t('period.label')}
                                    value={period}
                                    onValueChange={setPeriod}
                                    options={PERIOD_OPTIONS.map(opt => ({ value: opt.value, label: t(opt.labelKey) }))}
                                />
                            </>
                        }
                    />

                    {loading && !stats ? (
                        <DashboardSkeleton label={tc('status.loading')} />
                    ) : !stats ? (
                        <Notice tone="danger" role="alert">{t('status.loadError')}</Notice>
                    ) : (
                        <div className="grid grid-cols-1 gap-4 lg:grid-cols-3">
                            <AIHandlingCard stats={stats} />
                            <ResponseTimeCard stats={stats} />
                            <EscalationsCard stats={stats} />
                            <OpenConversationsCard stats={stats} />
                            <ToolUsageCard stats={stats} />
                            <DevicesCard stats={stats} />
                        </div>
                    )}
                </div>
            </main>
        </div>
    );
}

/** "in the last 7 days" / "7 hari terakhir", from the period the server actually answered for. */
function usePeriodPhrase(stats: Stats): string {
    const t = useT('dashboard');
    const { formatNumber } = useI18n();
    return t('period.inLast', { count: stats.period_days, days: formatNumber(stats.period_days) });
}

/** The headline number of a card. */
function Metric({ value, unit, caption }: { value: string; unit?: string; caption?: ReactNode }) {
    return (
        <div>
            <p className="text-2xl font-semibold tabular-nums text-ink">
                {value}
                {unit && <span className="ml-1.5 text-sm font-normal text-ink-soft">{unit}</span>}
            </p>
            {caption && <p className="mt-1 text-sm text-ink-soft">{caption}</p>}
        </div>
    );
}

function AIHandlingCard({ stats }: { stats: Stats }) {
    const t = useT('dashboard');
    const { formatNumber } = useI18n();
    const period = usePeriodPhrase(stats);
    const { rate, ai_only_conversations, escalated_conversations, total_conversations } = stats.ai_handling;
    const pct = Math.round(rate * 100);
    const hasData = total_conversations > 0;
    const share = (n: number) => `${(n / Math.max(1, total_conversations)) * 100}%`;
    return (
        <Card className="lg:col-span-2">
            <CardHeader title={t('aiHandling.title')} description={t('aiHandling.description', { period })} />
            <CardBody className="space-y-4">
                <Metric
                    value={hasData ? formatNumber(pct / 100, { style: 'percent' }) : '—'}
                    caption={hasData
                        ? t('aiHandling.caption', { handled: formatNumber(ai_only_conversations), total: formatNumber(total_conversations) })
                        : t('aiHandling.empty')}
                />
                {hasData && (
                    // AI-only and escalated add up to the total (handler.go), so the bar is the whole period.
                    <div aria-hidden className="flex h-2 gap-0.5 overflow-hidden rounded-badge bg-surface-sunken">
                        {ai_only_conversations > 0 && <div className="bg-brand" style={{ width: share(ai_only_conversations) }} />}
                        {escalated_conversations > 0 && <div className="bg-warning" style={{ width: share(escalated_conversations) }} />}
                    </div>
                )}
                {hasData && (
                    <dl className="grid grid-cols-1 gap-3 border-t pt-4 sm:grid-cols-3 sm:gap-4">
                        <Figure inline dot="bg-brand" label={t('aiHandling.handled')} value={formatNumber(ai_only_conversations)} />
                        <Figure inline dot="bg-warning" label={t('aiHandling.escalated')} value={formatNumber(escalated_conversations)} />
                        <Figure inline label={t('aiHandling.total')} value={formatNumber(total_conversations)} />
                    </dl>
                )}
            </CardBody>
        </Card>
    );
}

/**
 * A labelled number in a <dl>; `dot` is the legend colour of the chart above it.
 * `inline` puts label and number on one line on phones (single-column lists).
 */
function Figure({ label, value, dot, inline = false }: { label: string; value: string; dot?: string; inline?: boolean }) {
    return (
        <div className={inline ? 'flex items-baseline justify-between gap-3 sm:block' : undefined}>
            <dt className="flex items-center gap-1.5 text-sm text-ink-soft">
                {dot && <span aria-hidden className={`inline-block size-2 shrink-0 rounded-full ${dot}`} />}
                {label}
            </dt>
            <dd className={`text-lg font-semibold tabular-nums text-ink ${inline ? 'sm:mt-1' : 'mt-1'}`}>{value}</dd>
        </div>
    );
}

function ResponseTimeCard({ stats }: { stats: Stats }) {
    const t = useT('dashboard');
    const { formatNumber } = useI18n();
    const period = usePeriodPhrase(stats);
    const { median_seconds, p90_seconds, sample_size } = stats.response_time;
    return (
        <Card>
            <CardHeader title={t('responseTime.title')} description={t('responseTime.description', { period })} />
            <CardBody className="space-y-4">
                <dl>
                    <dt className="text-sm text-ink-soft">{t('responseTime.median')}</dt>
                    <dd className="mt-1 text-2xl font-semibold tabular-nums text-ink">{formatDuration(median_seconds, t, formatNumber)}</dd>
                </dl>
                {sample_size === 0 ? (
                    <p className="text-sm text-ink-soft">{t('responseTime.empty')}</p>
                ) : (
                    <dl className="grid grid-cols-2 gap-4 border-t pt-4">
                        <Figure label={t('responseTime.p90')} value={formatDuration(p90_seconds, t, formatNumber)} />
                        <Figure label={t('responseTime.sample')} value={formatNumber(sample_size)} />
                    </dl>
                )}
            </CardBody>
        </Card>
    );
}

function EscalationsCard({ stats }: { stats: Stats }) {
    const t = useT('dashboard');
    const { formatDate, formatNumber } = useI18n();
    const period = usePeriodPhrase(stats);
    const { count, trend, top_reasons } = stats.escalations;
    const maxTrend = Math.max(1, ...trend.map(day => day.count));
    const dayLabel = (ymd: string) => formatDate(parseDay(ymd), { day: 'numeric', month: 'short' }) || ymd;
    const weekday = (ymd: string) => formatDate(parseDay(ymd), { weekday: 'short' }) || '';
    const dayNumber = (ymd: string) => formatDate(parseDay(ymd), { day: 'numeric' }) || ymd;
    // Up to ~a week and a half, every bar gets its count and day; longer periods state the busiest day instead.
    const labelEachDay = trend.length <= 10;
    const busiest = trend.reduce((best, day) => (day.count > best.count ? day : best), trend[0] ?? { date: '', count: 0 });
    return (
        <Card className="lg:col-span-2">
            <CardHeader title={t('escalations.title')} description={t('escalations.description', { period })} />
            <CardBody className="space-y-5">
                <Metric value={formatNumber(count)} unit={t('escalations.countLabel', { count })} />
                {trend.length >= 2 && (
                    <figure>
                        <figcaption className="mb-2 text-xs font-medium text-ink-soft">{t('escalations.trendLabel')}</figcaption>
                        {labelEachDay ? (
                            <>
                                {/* A week fits a count and a day under every bar; the sr-only line reads the same values. */}
                                <div aria-hidden className="flex gap-1 sm:gap-2">
                                    {trend.map(day => (
                                        <div key={day.date} className="flex min-w-0 flex-1 flex-col items-center">
                                            <div className="flex h-24 w-full flex-col items-center justify-end gap-1 border-b">
                                                <span className="text-xs tabular-nums text-ink-soft">{formatNumber(day.count)}</span>
                                                {day.count > 0 && (
                                                    <div
                                                        className="w-full rounded-t-badge bg-brand"
                                                        style={{ height: `${Math.max(4, (day.count / maxTrend) * 64)}px` }}
                                                    />
                                                )}
                                            </div>
                                            <span className="mt-1.5 text-xs text-ink-soft">{weekday(day.date)}</span>
                                            <span className="text-xs tabular-nums text-ink-soft">{dayNumber(day.date)}</span>
                                        </div>
                                    ))}
                                </div>
                                <p className="sr-only">
                                    {trend.map(day => t('escalations.trendTooltip', { count: day.count, shown: formatNumber(day.count), date: dayLabel(day.date) })).join('; ')}
                                </p>
                            </>
                        ) : (
                            <>
                                {/* Too many days to label each bar: the busiest day is stated in text below, each day's count is in its tooltip. */}
                                <div aria-hidden className={`flex h-20 items-end border-b ${trend.length > 31 ? 'gap-px' : 'gap-0.5 sm:gap-1'}`}>
                                    {trend.map(day => (
                                        <div
                                            key={day.date}
                                            className="flex h-full flex-1 items-end"
                                            title={t('escalations.trendTooltip', { count: day.count, shown: formatNumber(day.count), date: dayLabel(day.date) })}
                                        >
                                            {day.count > 0 && (
                                                <div className="w-full rounded-t-badge bg-brand" style={{ height: `${Math.max(8, (day.count / maxTrend) * 100)}%` }} />
                                            )}
                                        </div>
                                    ))}
                                </div>
                                <div aria-hidden className="mt-1.5 flex justify-between gap-4 text-xs tabular-nums text-ink-soft">
                                    <span>{dayLabel(trend[0].date)}</span>
                                    <span>{dayLabel(trend[trend.length - 1].date)}</span>
                                </div>
                                {busiest.count > 0 && (
                                    <p className="mt-2 text-sm tabular-nums text-ink">
                                        {t('escalations.trendPeak', { count: busiest.count, shown: formatNumber(busiest.count), date: dayLabel(busiest.date) })}
                                    </p>
                                )}
                            </>
                        )}
                    </figure>
                )}
                {top_reasons.length === 0 ? (
                    <p className="text-sm text-ink-soft">{t('escalations.empty')}</p>
                ) : (
                    <div>
                        <h3 className="text-sm font-semibold text-ink">{t('escalations.reasonsTitle')}</h3>
                        <ul className="mt-1 divide-y">
                            {top_reasons.slice(0, 5).map((r, i) => (
                                <li key={i} className="flex items-start justify-between gap-4 py-2.5 text-sm">
                                    <span className="min-w-0 text-ink">{reasonLabel(r.reason, t)}</span>
                                    <span className="shrink-0 font-medium tabular-nums text-ink">{formatNumber(r.count)}</span>
                                </li>
                            ))}
                        </ul>
                    </div>
                )}
            </CardBody>
        </Card>
    );
}

function OpenConversationsCard({ stats }: { stats: Stats }) {
    const t = useT('dashboard');
    const { formatNumber } = useI18n();
    const { total, unread_total, by_channel } = stats.open_conversations;
    return (
        <Card>
            <CardHeader title={t('open.title')} description={t('open.description')} />
            <CardBody className="space-y-4">
                <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
                    <p className="text-2xl font-semibold tabular-nums text-ink">{formatNumber(total)}</p>
                    {unread_total > 0 && <Badge tone="warning">{t('open.unread', { count: formatNumber(unread_total) })}</Badge>}
                </div>
                {by_channel.length === 0 ? (
                    <p className="text-sm text-ink-soft">{t('open.empty')}</p>
                ) : (
                    <div>
                        <div className="flex justify-between gap-3 border-b pb-2 text-xs font-medium text-ink-soft">
                            <span>{t('open.byChannel')}</span>
                            <span>{t('open.openColumn')}</span>
                        </div>
                        <ul className="divide-y">
                            {by_channel.map(c => (
                                <li key={c.channel_id} className="flex items-start justify-between gap-3 py-2.5">
                                    <div className="min-w-0">
                                        <p className="truncate text-sm text-ink">
                                            {c.channel_name === DELETED_CHANNEL_NAME ? t('open.deletedChannel') : c.channel_name}
                                        </p>
                                        {c.unread > 0 && (
                                            <p className="mt-0.5 text-xs font-medium tabular-nums text-warning">{t('open.unread', { count: formatNumber(c.unread) })}</p>
                                        )}
                                    </div>
                                    <span className="shrink-0 text-sm font-medium tabular-nums text-ink">{formatNumber(c.open)}</span>
                                </li>
                            ))}
                        </ul>
                    </div>
                )}
            </CardBody>
        </Card>
    );
}

function ToolUsageCard({ stats }: { stats: Stats }) {
    const t = useT('dashboard');
    const { formatNumber } = useI18n();
    const period = usePeriodPhrase(stats);
    const { tool_usage } = stats;
    const max = Math.max(1, ...tool_usage.map(tool => tool.count));
    return (
        <Card className="lg:col-span-2">
            <CardHeader title={t('tools.title')} description={t('tools.description', { period })} />
            {tool_usage.length === 0 ? (
                <EmptyState>{t('tools.empty')}</EmptyState>
            ) : (
                <CardBody>
                    <ul className="space-y-4">
                        {tool_usage.map(tool => {
                            const nameKey = TOOL_KEY.get(tool.tool_name);
                            return (
                                <li key={tool.tool_name}>
                                    <div className="flex items-baseline justify-between gap-4 text-sm">
                                        <span className="min-w-0 truncate font-medium text-ink">{nameKey ? t(nameKey) : tool.tool_name}</span>
                                        <span className="shrink-0 font-semibold tabular-nums text-ink">{formatNumber(tool.count)}</span>
                                    </div>
                                    <div aria-hidden className="mt-1.5 flex h-2 gap-0.5 overflow-hidden rounded-badge bg-surface-sunken">
                                        {tool.succeeded > 0 && <div className="bg-brand" style={{ width: `${(tool.succeeded / max) * 100}%` }} />}
                                        {tool.failed > 0 && <div className="bg-danger" style={{ width: `${(tool.failed / max) * 100}%` }} />}
                                    </div>
                                    <p className="mt-1.5 text-xs tabular-nums text-ink-soft">
                                        {t('tools.succeeded', { count: formatNumber(tool.succeeded) })}
                                        {tool.failed > 0 && (
                                            <>
                                                {' · '}
                                                <span className="font-medium text-danger">{t('tools.failed', { count: formatNumber(tool.failed) })}</span>
                                            </>
                                        )}
                                    </p>
                                </li>
                            );
                        })}
                    </ul>
                </CardBody>
            )}
        </Card>
    );
}

function DevicesCard({ stats }: { stats: Stats }) {
    const t = useT('dashboard');
    const { formatRelativeTime } = useI18n();
    const { devices } = stats;
    return (
        <Card>
            <CardHeader title={t('devices.title')} description={t('devices.description')} />
            {devices.length === 0 ? (
                <EmptyState action={<Link href="/channels" className={buttonClasses({ variant: 'secondary' })}>{t('devices.connectCta')}</Link>}>
                    {t('devices.empty')}
                </EmptyState>
            ) : (
                <CardBody>
                    <ul className="divide-y border-t">
                        {devices.map(d => {
                            // The channel row's stored status, not a live check, hence "Recorded as connected".
                            const isConnected = d.status === 'CONNECTED';
                            return (
                                <li key={d.channel_id} className="flex items-start gap-3 py-3">
                                    <StatusDot tone={isConnected ? 'success' : 'danger'} className="mt-1.5" />
                                    <div className="min-w-0 flex-1">
                                        <p className="truncate text-sm font-medium text-ink">{d.name}</p>
                                        <p className="mt-0.5 text-xs text-ink-soft">
                                            {isConnected ? t('devices.connected') : t('devices.disconnected')}
                                            {' · '}
                                            {d.last_activity_at
                                                // Long style on purpose: narrow gives "selumbari" and "mgg lalu"
                                                // in Indonesian and "last wk." in English. An unparseable
                                                // timestamp falls back to the raw value, as before.
                                                ? t('devices.lastSeen', { time: formatRelativeTime(d.last_activity_at) || d.last_activity_at })
                                                : t('devices.noActivity')}
                                        </p>
                                    </div>
                                </li>
                            );
                        })}
                    </ul>
                </CardBody>
            )}
        </Card>
    );
}

/** First load only: the card grid's shape, no numbers. */
function DashboardSkeleton({ label }: { label: string }) {
    return (
        <div aria-busy="true" className="grid grid-cols-1 gap-4 lg:grid-cols-3">
            <span className="sr-only">{label}</span>
            {[true, false, true, false].map((wide, i) => (
                <Card key={i} className={wide ? 'lg:col-span-2' : undefined}>
                    <CardBody className="space-y-3">
                        <Skeleton className="w-40" />
                        <Skeleton className="w-56 max-w-full" />
                        <Skeleton shape="block" className="h-8 w-24" />
                        <Skeleton shape="block" className="h-2 w-full" />
                    </CardBody>
                </Card>
            ))}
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

import type { MessageTree } from '@/lib/i18n/types';

// Dashboard (src/app/dashboard).
// English is the source of truth: add keys here first, then mirror them in ../id/dashboard.ts.
export const dashboard = {
    header: {
        subtitle: 'How your AI is performing — handoffs, response time, and tool use.',
    },
    period: {
        last24h: '24h',
        last7d: '7d',
        last30d: '30d',
        last90d: '90d',
        lastDays: 'last {days}d',
    },
    status: {
        loadError: "Couldn't load the dashboard. Refresh the page or try again later.",
    },
    aiHandling: {
        title: 'AI Handling Rate',
        handled: 'AI handled',
        escalated: 'Escalated',
        total: 'Total conversations',
        empty: 'No conversations yet in this period.',
    },
    escalations: {
        title: 'Escalations',
        trendTooltip: { one: '{date}: {shown} escalation', other: '{date}: {shown} escalations' },
        empty: 'No escalations yet.',
        reasons: {
            aiUnavailable: 'The AI service was unavailable',
            routerUnavailable: 'The AI service was unavailable while choosing an agent',
            outsideKnowledge: 'Question not covered by your business knowledge',
            agentCouldNotAnswer: "The agent couldn't answer",
            noReason: 'No reason given',
        },
    },
    open: {
        title: 'Open Conversations',
        unreadTotal: '({count} unread)',
        unread: '{count} unread',
        empty: 'All quiet — no open conversations.',
        deletedChannel: 'Deleted channel',
    },
    responseTime: {
        title: 'AI Response Time',
        median: 'Median',
        p90: '90% within',
        sample: 'Replies',
        empty: 'No AI replies recorded yet. Median appears after the first reply.',
    },
    duration: {
        milliseconds: '{value}ms',
        seconds: '{value}s',
        minutes: '{value}m',
        hours: '{value}h',
    },
    devices: {
        title: 'WhatsApp Devices',
        empty: 'No channels configured.',
        lastSeen: 'active {time}',
        noActivity: 'no activity yet',
    },
    tools: {
        title: 'Tool Usage',
        emptyTitle: 'No tools used yet.',
        emptyHint: 'Tools the AI uses, like sending images or asking another agent, show up here.',
        succeeded: '{count} succeeded',
        failed: '{count} failed',
        names: {
            sendImage: 'Send image',
            askOtherAgent: 'Ask another agent',
            escalateToHuman: 'Hand over to team',
        },
    },
} satisfies MessageTree;

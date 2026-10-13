import type { MessageTree } from '@/lib/i18n/types';

// Dashboard (src/app/dashboard).
// English is the source of truth: add keys here first, then mirror them in ../id/dashboard.ts.
export const dashboard = {
    header: {
        subtitle: 'How your AI is doing: conversations it finished, handoffs to your team, reply time and actions.',
    },
    period: {
        label: 'Period',
        last24h: '24 hours',
        last7d: '7 days',
        last30d: '30 days',
        last90d: '90 days',
        // Sentence ending used in card descriptions; {days} is the formatted number.
        inLast: { one: 'in the last day', other: 'in the last {days} days' },
    },
    status: {
        loadError: "Couldn't load the dashboard. Refresh the page or try again in a few minutes.",
    },
    aiHandling: {
        title: 'AI handling rate',
        description: 'Conversations with a customer message {period}.',
        caption: '{handled} of {total} finished by the AI without a handoff to your team',
        handled: 'Finished by AI',
        escalated: 'Handed to your team',
        total: 'Total conversations',
        empty: 'No customer messages in this period yet.',
    },
    escalations: {
        title: 'Handoffs to your team',
        description: 'Times the AI passed a conversation to your team {period}.',
        countLabel: { one: 'handoff', other: 'handoffs' },
        trendLabel: 'Handoffs per day',
        trendTooltip: { one: '{date}: {shown} handoff', other: '{date}: {shown} handoffs' },
        trendPeak: { one: 'Busiest day: {date}, {shown} handoff', other: 'Busiest day: {date}, {shown} handoffs' },
        reasonsTitle: 'Most common reasons',
        empty: 'The AI has not handed any conversation to your team in this period.',
        reasons: {
            aiUnavailable: 'The AI service was unavailable',
            routerUnavailable: 'The AI service was unavailable while choosing an agent',
            outsideKnowledge: 'Question not covered by your business knowledge',
            agentCouldNotAnswer: "The agent couldn't answer",
            noReason: 'No reason given',
        },
    },
    open: {
        title: 'Open conversations',
        description: 'Not marked as done yet, across all channels, right now.',
        unread: '{count} unread',
        byChannel: 'By channel',
        openColumn: 'Open',
        empty: 'No open conversations right now.',
        deletedChannel: 'Deleted channel',
    },
    responseTime: {
        title: 'AI reply time',
        description: 'From a customer message to the first AI reply, {period}.',
        median: 'Median reply time',
        p90: '90% of replies within',
        sample: 'Replies measured',
        empty: 'No AI replies yet in this period. The reply time appears after the first one.',
    },
    duration: {
        milliseconds: '{value} ms',
        seconds: '{value} s',
        minutes: '{value} min',
        hours: '{value} h',
    },
    devices: {
        title: 'WhatsApp devices',
        description: 'Last recorded status of each channel.',
        connected: 'Recorded as connected',
        disconnected: 'Not connected',
        empty: 'Connect a WhatsApp number to see its status here.',
        connectCta: 'Connect WhatsApp',
        lastSeen: 'active {time}',
        noActivity: 'no activity yet',
    },
    tools: {
        title: 'AI actions',
        description: 'Actions the AI took while replying, {period}.',
        empty: 'Actions the AI takes while replying, like sending an image or asking another agent, show up here.',
        succeeded: '{count} succeeded',
        failed: '{count} failed',
        names: {
            sendImage: 'Send image',
            askOtherAgent: 'Ask another agent',
            escalateToHuman: 'Hand over to team',
        },
    },
} satisfies MessageTree;

import type { MessageTree } from '@/lib/i18n/types';

// Channels screen (src/app/channels).
// English is the source of truth: add keys here first, then mirror them in ../id/channels.ts.
export const channels = {
    header: {
        title: 'Connected Channels',
        subtitle: 'Manage the WhatsApp numbers connected to your workspace.',
    },
    routing: {
        label: 'Assigned Agent',
        humanOnly: 'Human Only',
        allAgents: 'All Agents (Auto)',
        chooseAgents: 'Smart Routing (Choose Agents)',
        singleAgent: 'Single Agent',
        routeAmong: 'Route among',
        noAgents: 'No agents yet — create one first.',
        scopedSummary: {
            one: 'Smart routing across {count} agent.',
            other: 'Smart routing across {count} agents.',
        },
        autoSummary: 'Auto-routed to the best agent.',
    },
    fallback: {
        label: 'Fallback Number',
        placeholder: '6281234567890 (required)',
        required: 'Required before you can go live.',
    },
    replies: {
        label: 'AI Replies',
        testMode: 'Test mode',
        live: 'Live',
        testModeHint: 'Only replies to allowed numbers.',
        liveHint: 'Replies to everyone.',
        turnOffTestMode: 'Turn off test mode (go live)',
        turnOnTestMode: 'Turn on test mode',
    },
    sync: {
        running: 'Syncing history…',
        done: 'History synced',
        pending: 'History pending',
        resync: 'Re-sync',
        resyncTitle: 'Re-fetch chat history from WhatsApp',
    },
    add: {
        title: 'Add New WhatsApp',
        description: 'Connect another number to your workspace.',
        connect: 'Connect WhatsApp',
        nameTitle: 'Name your channel',
        nameDescription: 'Give this connection a friendly name.',
        namePlaceholder: 'e.g. Support, Sales...',
        generateQr: 'Generate QR',
    },
    qr: {
        title: 'Scan QR Code',
        alt: 'WhatsApp QR Code',
        instructions: 'Scan in WhatsApp → <b>Linked Devices</b>',
    },
    confirm: {
        goLiveMessage: 'Go live? Your AI will start replying to ALL incoming WhatsApp messages on this number, not just your allowed test numbers.',
        goLiveLabel: 'Go live',
    },
    toast: {
        testModeOn: 'Test mode on — AI only replies to allowed numbers.',
        liveOn: 'Live — AI now replies to everyone.',
    },
    errors: {
        qrFailed: "Couldn't get a QR code. Please try again in a moment.",
        disconnectFailed: 'Failed to disconnect',
        assignFailed: 'Failed to assign AI Agent',
        pickAgent: 'Pick at least one agent for smart routing.',
        routingFailed: 'Failed to update smart routing',
        fallbackFailed: 'Failed to set fallback number',
        fallbackRequired: 'Add a fallback number before going live — the AI needs someone on your team to hand off to.',
        testModeFailed: 'Failed to update test mode',
        resyncUnavailable: "History sync isn't available for this channel. Reconnect it by scanning the QR code.",
        resyncNotFound: "This channel couldn't be found. Refresh the page and try again.",
        resyncFailed: "Couldn't start syncing history. Please try again.",
    },
} satisfies MessageTree;

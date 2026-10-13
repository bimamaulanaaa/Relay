import type { MessageTree } from '@/lib/i18n/types';

// Channels screen (src/app/channels).
// English is the source of truth: add keys here first, then mirror them in ../id/channels.ts.
// The page title is the sidebar label (nav.channels).
export const channels = {
    header: {
        subtitle: 'Manage the WhatsApp numbers connected to Relay.',
    },
    status: {
        checking: 'Checking…',
        unknown: 'Status unknown',
    },
    card: {
        offlineTitle: "New messages aren't arriving",
        offlineBody: 'Check Linked devices in WhatsApp on your phone, or disconnect this number and connect it again with a new QR code.',
    },
    routing: {
        label: 'Who replies',
        // Option labels stay short: on a phone the select is about 250px wide. The hint under it explains the choice.
        humanOnly: 'Team only, no AI',
        allAgents: 'All agents',
        chooseAgents: 'Selected agents',
        singleAgent: 'One agent',
        humanHint: "The AI doesn't reply here. Your team answers from the Inbox.",
        agentHint: '{agent} replies to every message on this number.',
        autoHint: 'Relay picks the best-suited agent for each conversation.',
        scopedHint: {
            one: 'Relay sends every conversation to the {count} agent you selected.',
            other: 'Relay picks among the {count} agents you selected for each conversation.',
        },
        routeAmong: 'Agents that can reply',
        noAgents: 'No agents yet. Create one in AI Agents first.',
    },
    fallback: {
        label: 'Fallback number',
        placeholder: '6281234567890',
        hint: 'Relay sends a WhatsApp alert to this number when the AI hands a conversation to your team.',
        requiredHint: 'Required before you turn off test mode, so the AI can hand conversations to your team.',
    },
    replies: {
        testMode: 'Test mode',
        testModeHint: 'The AI only replies to these test numbers:',
        // Shown when test mode is on but no test number has been allowed yet.
        testModeEmpty: "No test numbers yet, so the AI isn't replying to anyone. Turn off test mode when you're ready.",
        testNumbers: 'Test numbers',
        liveHint: 'The AI replies to every customer who messages this number.',
        humanOnlyHint: "The AI doesn't reply on this number, so test mode has no effect yet.",
    },
    sync: {
        running: 'Syncing chat history…',
        done: 'Chat history synced',
        pending: 'Chat history not synced yet',
        resync: 'Sync again',
    },
    add: {
        connect: 'Connect WhatsApp',
        title: 'Connect a WhatsApp number',
        description: 'Name the number, then scan a QR code with your phone.',
        nameLabel: 'Channel name',
        nameHint: 'Helps you tell this number apart in Relay.',
        namePlaceholder: 'e.g. CS Toko Sinar Jaya',
        generateQr: 'Show QR code',
        generatingQr: 'Creating QR code…',
        empty: 'Connect your business WhatsApp number so customer messages arrive in the Inbox and the AI can reply.',
    },
    privacy: {
        title: 'Before you scan',
        linked: 'Relay joins as a linked device, like WhatsApp Web. Your phone keeps working.',
        history: 'Your chat history is copied to the Inbox, and new messages are kept there.',
        testMode: "New numbers start in test mode, so the AI doesn't reply to customers yet.",
        unlink: 'Disconnect at any time here, or from Linked devices on your phone.',
        // Same title as the onboarding step (onboarding.unofficialTitle), so the risk reads the same everywhere.
        riskTitle: 'Not the official WhatsApp Business API',
        risk: 'WhatsApp can restrict or block numbers connected this way. Read the <terms>Terms of Service</terms>.',
    },
    limit: {
        title: "You've reached your plan's number limit",
        body: 'Disconnect a number you no longer use, or upgrade your plan to connect another one.',
    },
    qr: {
        title: 'Scan the QR code',
        description: 'For {name}',
        alt: 'WhatsApp QR code',
        step1: 'Open WhatsApp on the phone that uses this number.',
        step2: 'Go to <b>Settings</b> (iPhone) or the three-dot menu (Android), then <b>Linked devices</b>.',
        step3: 'Tap <b>Link a device</b> and point the camera at this code.',
        waiting: 'Waiting for the scan…',
        refreshHint: 'The code refreshes by itself. This page updates once the number is connected.',
        // Shown on phone-sized screens only: a QR on this screen can't be scanned by this same phone.
        otherDevice: 'Scan with the phone that uses this number. If the number is on this phone, open this page on a computer.',
        expired: 'This QR code has expired. Create a new one to connect the number.',
        broken: "The QR code couldn't be shown. Create a new one to try again.",
        newCode: 'Create new QR code',
    },
    confirm: {
        goLiveTitle: 'Let the AI reply to all customers?',
        goLiveMessage: 'The AI will reply to everyone who messages {name}, not only your test numbers. You can turn test mode back on at any time.',
        goLiveLabel: 'Go live',
        disconnectTitle: 'Disconnect {name}?',
        disconnectMessage: 'Relay logs out of WhatsApp on this number: new messages stop arriving and the AI stops replying. Existing conversations stay in the Inbox. To use the number again, scan a new QR code.',
        resyncTitle: 'Sync chat history again?',
        resyncMessage: 'Relay fetches the chat history from WhatsApp again and only adds messages that are missing. Nothing in the Inbox is deleted. This can take a few minutes.',
        resyncLabel: 'Sync again',
    },
    toast: {
        testModeOn: 'Test mode on. The AI only replies to test numbers.',
        liveOn: 'Test mode off. The AI now replies to all customers.',
        fallbackSaved: 'Fallback number saved.',
        fallbackRemoved: 'Fallback number removed.',
        routingSaved: 'Reply settings saved.',
        disconnected: '{name} is disconnected.',
    },
    errors: {
        loadFailed: "Couldn't load your numbers. Check your connection and try again.",
        qrFailed: "Couldn't create a QR code. Wait a moment, then try again.",
        disconnectFailed: "Couldn't disconnect this number. Please try again.",
        assignFailed: "Couldn't save who replies. Please try again.",
        pickAgent: 'Pick at least one agent.',
        routingFailed: "Couldn't save the selected agents. Please try again.",
        fallbackFailed: "Couldn't save the fallback number. Please try again.",
        fallbackRequired: 'Add a fallback number first. The AI needs a number on your team to hand conversations to.',
        testModeFailed: "Couldn't change test mode. Please try again.",
        resyncUnavailable: "History sync isn't available for this channel. Reconnect it by scanning the QR code.",
        resyncNotFound: "This channel couldn't be found. Refresh the page and try again.",
        resyncFailed: "Couldn't start syncing history. Please try again.",
    },
} satisfies MessageTree;

import type { MessageTree } from '@/lib/i18n/types';

// Onboarding wizard (src/app/onboarding).
// English is the source of truth: add keys here first, then mirror them in ../id/onboarding.ts.
export const onboarding = {
    header: {
        skip: 'Skip setup',
        // Phone-width label for the same action.
        skipShort: 'Skip',
    },
    progress: {
        step: 'Step {current} of {total}: {name}',
        stepShort: 'Step {current} of {total}',
        // The four stages the progress bar names. The template and the form
        // questions are both part of "build".
        stages: {
            build: 'Create your AI agent',
            connect: 'Connect WhatsApp',
            test: 'Test it',
            live: 'Go live',
        },
    },
    welcome: {
        title: 'Welcome to Relay',
        subtitle: 'Set up an AI agent that replies to your customers on WhatsApp, in four steps.',
        // One line per stage, under the stage names above.
        steps: {
            build: 'Describe your business in a chat, or pick a template and fill in a short form.',
            connect: 'Scan a QR code with the phone that has your business number, the way you link WhatsApp Web.',
            test: 'Message your business number from another phone and check the reply. During the test the AI replies only to that number.',
            live: 'Turn the AI on for all customers when you are ready. Until then it stays in test mode.',
        },
        start: 'Start setup',
    },
    method: {
        title: 'Choose how to create your agent',
        subtitle: 'Either way, you can change the agent later under AI Agents.',
        languageLabel: 'Reply language',
        languageHint: 'Match the customer: the AI replies in the language the customer writes in.',
        languages: {
            indonesian: 'Bahasa Indonesia',
            english: 'English',
            auto: 'Match the customer',
        },
        howLabel: 'How to create it',
        chatTitle: 'Describe it in a chat',
        chatText: 'Tell our assistant about your business. It drafts the agent for you to check.',
        templateTitle: 'Start from a template',
        templateText: 'Pick a role (customer support, sales, receptionist) and fill in a short form.',
    },
    builder: {
        title: 'Create your agent in a chat',
        subtitle: 'Answer in everyday language. The assistant drafts the agent from your answers.',
        greeting:
            "Hi, I'll help you set up an AI agent that replies to your customers on WhatsApp. Tell me about your business and what the agent should handle, in your own words. You can also attach documents or images the agent should know about.",
        attachedNote: { one: 'Attached file: {names}', other: 'Attached files: {names}' },
        creating: 'Creating your agent…',
        reading: 'Reading your document…',
        thinking: 'Writing a reply…',
        // Saved as the agent's name when the draft has none.
        defaultAgentName: 'My Assistant',
        composerLabel: 'Message to the assistant',
        sendLabel: 'Send',
        captionLabel: 'When should the agent send this image?',
        captionPlaceholder: 'e.g. when a customer asks for the size chart',
        removeAttachment: 'Remove {name}',
        attachTitle: 'Attach documents or images',
        inputPlaceholder: 'Write a message…',
        hint: 'Never share passwords or API keys here. Attached files are added to the agent after it is created.',
        hintIntegrations:
            "Never share passwords or API keys here; you'll connect those securely later. Attached files are added to the agent after it is created.",
        draftLabel: 'Draft agent',
        draftPending: 'The draft appears here once the assistant knows enough about your business. You can then create the agent.',
        showInstructions: 'Show instructions',
        createFromDraft: 'Create agent',
    },
    picker: {
        title: 'What will your agent do?',
        subtitle: 'Pick the closest role. You can change it later.',
    },
    questions: {
        title: 'Tell us a bit about your {role}',
        subtitle: 'Everyday language is fine. The AI uses your answers to reply the way you would.',
        submit: 'Create agent',
        submitting: 'Creating agent…',
        // Fills {role} in the title, looked up by template id.
        roles: {
            support: 'customer support',
            sales: 'sales assistant',
            receptionist: 'front desk',
            custom: 'AI agent',
        },
    },
    connect: {
        // Saved as the channel's name, which the inbox and dashboard show.
        defaultChannelName: 'My WhatsApp',
        title: 'Connect your WhatsApp',
        intro: 'Scan a QR code with the phone that has your business number. Relay connects as a linked device, the same way WhatsApp Web does.',
        // What the backend actually does once a number is linked (gateway_wa/sync.go,
        // the webhook and broker test mode). Keep these true if that code changes.
        facts: {
            copiedLabel: 'What Relay stores',
            copiedText:
                'Personal chats on this number, including past ones: contact names, numbers and profile photos, and the messages with their attachments. They appear in your Inbox.',
            ignoredLabel: 'What Relay ignores',
            ignoredText: 'Group chats. Relay does not store them or reply to them.',
            repliesLabel: 'AI replies',
            repliesText:
                'The AI starts in test mode and replies only to one number you choose. Other messages still arrive in your Inbox, without an AI reply.',
            disconnectLabel: 'How to disconnect',
            disconnectText:
                'Any time under Channels, or on your phone under Linked devices. Chats already stored stay in Relay until you delete them in Settings.',
        },
        unofficialTitle: 'Not the official WhatsApp Business API',
        unofficialText: 'WhatsApp can restrict or block numbers connected this way. <terms>Read the terms of service</terms>',
        showQr: 'Show QR code',
        scanTitle: 'Scan the QR code with WhatsApp',
        scanIntro: 'Use the phone that has your business number.',
        scanSteps: {
            open: 'Open WhatsApp on the phone.',
            menu: 'Tap Settings (iPhone) or the ⋮ menu (Android), then Linked devices.',
            link: 'Tap Link a device and point the camera at this code.',
        },
        qrAlt: 'QR code to link WhatsApp',
        // Shown on phones only, above the QR code.
        sameDeviceHint:
            "A phone can't scan a code on its own screen. If this phone has your business number, open this page on a computer or tablet.",
        waiting: 'Waiting for you to scan…',
        connected: 'WhatsApp connected',
        connectedWithPhone: 'WhatsApp +{phone} connected',
        syncing: 'Loading your past chats in the background. This can take a few minutes.',
        testTitle: 'Set up a test',
        testText: 'Until you go live, the AI replies only to your test number. You can also go live right away.',
        testLabel: 'Test number',
        testHint: 'Another WhatsApp number to send the test from, not this business number. Start with the country code.',
        phonePlaceholder: '6281234567890',
        fallbackLabel: 'Fallback number',
        fallbackHelp: "When the AI can't help, or a customer asks for a person, the chat is handed to this number.",
        fallbackError: 'Enter a fallback number with the country code, e.g. 6281234567890.',
        continueToTest: 'Continue to test',
        // Shown while "Continue to test" is disabled.
        continueHint: 'Enter a test number and a fallback number to continue to the test.',
        goLiveNow: 'Go live without testing',
    },
    test: {
        title: 'Send a test message',
        instructions:
            'From <b>+{from}</b>, send any WhatsApp message to your business number. The AI reply arrives on the test phone.',
        instructionsWithPhone:
            'From <b>+{from}</b>, send any WhatsApp message to <b>+{to}</b>. The AI reply arrives on the test phone.',
        waitingTitle: 'Waiting for your test message…',
        waitingText: 'This page updates by itself when the message arrives.',
        success: 'Test message received',
        successText: 'Relay received your message and the AI is preparing a reply. Check the test phone for it.',
        continue: 'Continue',
        skip: 'Skip the test',
    },
    done: {
        title: 'Setup complete',
        text: 'Your AI is in <strong>test mode</strong>: it replies only to your test number. Go live when you are ready to serve customers.',
        warningTitle: 'Once live, the AI replies to every personal chat',
        warningText:
            'That includes messages from friends and family. Group chats get no AI reply. In the Inbox you can pick contacts the AI should not reply to.',
        stayInTest: 'Stay in test mode',
        goLive: 'Go live',
    },
    confirm: {
        goLiveNowTitle: 'Go live without testing?',
        goLiveNowMessage:
            'The AI starts replying right away to all new messages in personal chats on this number. You can switch back to test mode any time under Channels.',
        goLiveTitle: 'Go live?',
        goLiveMessage:
            'The AI starts replying to all new messages in personal chats on this number. You can switch back to test mode any time under Channels.',
        goLive: 'Go live',
    },
    toast: {
        agentCreated: 'Agent created.',
        uploadFailed: 'Could not upload {name}. You can add it later under AI Agents.',
        pickTemplate: 'Pick a role to continue.',
        live: 'The AI is live and replies to personal chats on this number.',
        stayingInTest: 'Staying in test mode. You can go live later under Channels.',
    },
    errors: {
        createAgent: 'Could not create the agent. Please try again.',
        qr: 'Could not get a QR code. Please try again in a moment.',
        channelNotFound: 'Channel not found yet. Give it a moment and try again.',
        saveChannel: 'Could not save the channel settings. Please try again.',
        fallbackRequired: 'Enter a fallback number first. The AI needs someone to hand chats to.',
        invalidTestNumber: 'Enter a valid WhatsApp number with the country code, e.g. 6281234567890.',
        goLive: 'Could not go live. You can go live later under Channels.',
        assistant: 'Could not reach the setup assistant. Please try again.',
    },
} satisfies MessageTree;

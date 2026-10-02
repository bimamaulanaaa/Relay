import type { MessageTree } from '@/lib/i18n/types';

// Onboarding wizard (src/app/onboarding).
// English is the source of truth: add keys here first, then mirror them in ../id/onboarding.ts.
export const onboarding = {
    header: {
        skip: 'Skip onboarding',
    },
    progress: {
        step: 'Step {current} of {total}',
        complete: '{percent}% complete',
    },
    welcome: {
        title: 'Welcome to Relay',
        subtitle: 'Set up an AI that replies to your customers on WhatsApp. Takes about 5 minutes — no code, no jargon.',
        buildTitle: 'Build your AI',
        buildText: 'Chat with us, or pick a role.',
        connectTitle: 'Connect WhatsApp',
        connectText: 'Scan a QR — same as Web.',
        testTitle: 'Test it live',
        testText: 'See a real reply in seconds.',
        start: "Let's go",
    },
    method: {
        title: 'How do you want to build your AI?',
        subtitle: 'Chat with our assistant, or pick a ready-made role and fill in a short form.',
        languageLabel: 'What language should your AI reply in?',
        languages: {
            indonesian: 'Bahasa Indonesia',
            english: 'English',
            auto: 'Auto (match the customer)',
        },
        chatTitle: 'Build with AI',
        recommended: 'Recommended',
        chatText: 'Answer a few questions in chat — we draft everything for you.',
        templateTitle: 'Choose a template',
        templateText: 'Pick a role — support, sales, receptionist — and fill a short form.',
    },
    builder: {
        title: 'Build with AI',
        subtitle: "Answer in plain language — I'll draft your AI from your answers.",
        greeting:
            "Hi! I can help you build any kind of AI agent — support, sales, bookings, an FAQ bot, a personal assistant, whatever you have in mind. Tell me what you'd like it to do, in your own words. You can also attach documents or images to give it knowledge.",
        attachedNote: { one: '[Attached file: {names}]', other: '[Attached files: {names}]' },
        creating: 'Creating your agent…',
        reading: 'Reading your document…',
        thinking: 'Thinking…',
        // Saved as the agent's name when the draft has none.
        defaultAgentName: 'My Assistant',
        captionPlaceholder: 'Caption — when should the agent send this image?',
        createFromDraft: 'Create Agent from this draft',
        attachTitle: 'Attach documents or images',
        inputPlaceholder: 'Describe what you want, or ask a question…',
        hint: "Keep chatting to refine your agent, and click <b>Create Agent</b> when you're happy. Never share passwords or API keys here. Attached files are added to your agent after it's created.",
        hintIntegrations:
            "Keep chatting to refine your agent, and click <b>Create Agent</b> when you're happy. Never share passwords or API keys here — you'll connect those securely later. Attached files are added to your agent after it's created.",
    },
    picker: {
        title: 'What is your AI for?',
        subtitle: 'Pick the role that fits — you can always tweak it later.',
    },
    questions: {
        title: 'Tell us a bit about your {role}',
        subtitle: 'Plain English is fine. The AI uses these answers to talk like you.',
        submit: 'Create my AI',
        // Fills {role} in the title, looked up by template id.
        roles: {
            support: 'customer support',
            sales: 'sales assistant',
            receptionist: 'front desk / receptionist',
            custom: 'AI agent',
        },
    },
    connect: {
        // Saved as the channel's name, which the inbox and dashboard show.
        defaultChannelName: 'My WhatsApp',
        connected: 'WhatsApp connected',
        connectedWithPhone: 'WhatsApp connected ({phone})',
        syncing: 'Loading your past chats in the background — this can take a few minutes.',
        testTitle: 'Test it first (recommended)',
        testText:
            'Enter a phone number you can message <strong>from another phone</strong>. Your AI will only reply to this number until you go live — a safe way to try it. Or skip and go live right away.',
        phonePlaceholder: 'e.g. 6281234567890',
        fallbackLabel: 'Human fallback number',
        fallbackHelp: "When the AI can't help — or a customer asks for a person — it hands the chat to this number. Required.",
        continueToTest: 'Continue to test',
        goLiveNow: 'Skip the test — go live now',
        title: 'Connect your WhatsApp',
        intro: "We'll show a QR code — scan it from <b>WhatsApp → Settings → Linked Devices</b> on the phone you want to use.",
        safeTitle: "Don't worry — we won't spam your contacts",
        safeText:
            "After connecting, your AI starts in <strong>test mode</strong>. It only replies to a number you choose, so you can try it safely. You go live when you're ready.",
        showQr: 'Show QR code',
        scanTitle: 'Scan with WhatsApp',
        scanSteps: 'Open WhatsApp → Settings → Linked Devices → Link a device',
        qrAlt: 'QR code',
        waiting: 'Waiting for you to scan...',
    },
    test: {
        title: 'Try it out',
        instructions:
            'From <b>+{from}</b>, send a WhatsApp message to your business number. Your AI should reply within a few seconds.',
        instructionsWithPhone:
            'From <b>+{from}</b>, send a WhatsApp message to <b>+{to}</b>. Your AI should reply within a few seconds.',
        waitingTitle: 'Waiting for your test message...',
        waitingText: 'Open WhatsApp on the test phone and send any message.',
        success: 'It works! 🎉',
        successText: 'The AI received your message and is generating a reply.',
        continue: 'Looks good, continue',
        skip: 'Skip test',
    },
    done: {
        title: "You're set up!",
        text: "Your AI is ready. Right now it's in <strong>test mode</strong> — it only replies to the number you tested with. Flip to live whenever you're ready for real customers.",
        warningTitle: 'Going live means everyone',
        warningText:
            'Once live, the AI replies to every new message — including friends and group chats. You can exclude specific contacts from inbox settings.',
        stayInTest: 'Stay in test mode',
        goLive: 'Go live',
    },
    confirm: {
        goLiveNowTitle: 'Go live now?',
        goLiveNowMessage:
            'Your AI will start replying to ALL incoming messages on this WhatsApp number right away. You can switch to test mode later from channel settings.',
        goLiveTitle: 'Go live?',
        goLiveMessage:
            'Your AI will start replying to ALL incoming messages on this WhatsApp number. You can switch back to test mode any time from channel settings.',
        goLive: 'Go live',
    },
    toast: {
        agentCreated: 'Agent created.',
        uploadFailed: 'Could not upload {name}',
        pickTemplate: 'Pick one to continue.',
        live: "You're live! 🎉",
        stayingInTest: 'Staying in test mode. You can flip to live later from channel settings.',
    },
    errors: {
        createAgent: 'Could not create the agent. Please try again.',
        qr: 'Could not get a QR code. Please try again in a moment.',
        channelNotFound: 'Channel not found yet — give it a moment and retry.',
        saveChannel: 'Failed to save channel settings. Try again.',
        fallbackRequired: 'Enter a Human Fallback number first — the AI needs someone to escalate to.',
        invalidTestNumber: 'Enter a valid WhatsApp number including the country code, e.g. 6281234567890.',
        goLive: 'Failed to go live. You can toggle test mode later.',
        assistant: 'Could not reach the setup assistant. Please try again.',
    },
} satisfies MessageTree;

import type { MessageTree } from '@/lib/i18n/types';

// Copy for the public homepage (src/app/page.tsx).
// English is the source of truth: add keys here first, then mirror them in ../id/home.ts.
export const home = {
    nav: {
        logoAlt: 'Relay logo',
        pricing: 'Pricing',
        signIn: 'Sign in',
        getStarted: 'Get started',
    },
    hero: {
        badge: 'AI customer conversations for WhatsApp',
        title: '<line>Every customer,</line><em>answered</em> in seconds.',
        body: 'Relay is a WhatsApp CRM with an AI agent that auto-replies to your customers from your own knowledge base — and quietly hands off to your team when a human is needed.',
        startFree: 'Start free',
        signIn: 'Sign in to workspace',
        note: 'Free Starter plan · no card required.',
    },
    chat: {
        online: 'online',
        now: 'now',
        replied: 'replied automatically · {seconds}s',
    },
    features: {
        heading: 'What Relay does',
        items: {
            answers: {
                title: 'Answers in seconds',
                body: 'An AI agent replies to every WhatsApp message the moment it lands — in your business’s voice, day or night.',
            },
            grounded: {
                title: 'Grounded in your facts',
                body: 'Upload your catalogue, prices and FAQs. Relay answers from your knowledge base, never from thin air.',
            },
            handoff: {
                title: 'Hands off to humans',
                body: 'Routine handled automatically; the moment a real person is needed, the conversation slides to your team.',
            },
            inbox: {
                title: 'One shared inbox',
                body: 'Your whole team works every customer chat from a single, live WhatsApp inbox.',
            },
        },
    },
    steps: {
        heading: 'Live in three steps.',
        items: {
            connect: {
                title: 'Connect WhatsApp',
                body: 'Scan one QR code to link your business number.',
            },
            train: {
                title: 'Train your agent',
                body: 'Add your knowledge and set the tone — no code.',
            },
            live: {
                title: 'Go live',
                body: 'Relay starts replying automatically. You stay in control.',
            },
        },
    },
    pricing: {
        heading: 'Simple pricing.',
        intro: 'Start free, upgrade as you grow. Prices in IDR, billed monthly. Cancel anytime.',
        mostPopular: 'Most popular',
        startFree: 'Start free',
        choose: 'Choose {plan}',
        plans: {
            starter: { tagline: 'Try Relay with your personal WhatsApp.' },
            pro: { tagline: 'For small businesses running 1–3 numbers.' },
            business: { tagline: 'For teams and multiple locations.' },
        },
        limits: {
            numbers: { one: '{shown} WhatsApp number', other: '{shown} WhatsApp numbers' },
            agents: { one: '{shown} AI agent', other: '{shown} AI agents' },
            conversations: { one: '{shown} conversation / month', other: '{shown} conversations / month' },
            integrations: 'Tool integrations (coming soon)',
            unlimitedNumbers: 'Unlimited WhatsApp numbers',
            unlimitedAgents: 'Unlimited AI agents',
            unlimitedConversations: 'Unlimited conversations',
            everythingInPro: 'Everything in Pro',
        },
    },
    cta: {
        title: 'Let AI handle the replies.',
        body: 'Set up your agent and connect WhatsApp in minutes.',
        button: 'Create your workspace',
    },
    footer: {
        tagline: 'AI customer conversations',
        privacy: 'Privacy',
        terms: 'Terms',
        refund: 'Refund',
        faq: 'FAQ',
        contact: 'Contact',
    },
} satisfies MessageTree;

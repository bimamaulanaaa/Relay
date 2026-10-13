import type { MessageTree } from '@/lib/i18n/types';

// Copy for the public homepage (src/app/page.tsx).
// English is the source of truth: add keys here first, then mirror them in ../id/home.ts.
//
// Every claim here has to match what the product does today: replies come from
// the knowledge the owner adds, escalation stops the AI and alerts the
// fallback number (backend/internal/broker), paid plans are one-off 30-day
// periods with no auto-renewal (backend/internal/billing/store.go), and tool
// integrations are not shipped yet (src/lib/features.ts).
export const home = {
    nav: {
        label: 'Main',
        pricing: 'Pricing',
        signIn: 'Sign in',
    },
    hero: {
        title: 'An AI agent that answers your business WhatsApp',
        body: 'Relay replies to your customers on WhatsApp using the catalogue, prices and store policies you give it. When a customer needs a person, the chat goes to your team, who reply from the Relay inbox.',
        signUp: 'Sign up free',
        note: 'Free for 1 number and 100 conversations a month. No credit card needed.',
    },
    // An example thread in the Relay inbox. The contact and channel names are
    // fixture names kept in page.tsx; the messages are translated so the
    // visitor can read the exchange. {price} is filled in with formatCurrency.
    demo: {
        today: 'Today',
        team: 'Team',
        messages: {
            question: 'Hi, is the parang batik shirt still available in size L? How much is it?',
            answer: 'Yes, it is. The hand-drawn parang batik shirt in size L is {price}, and we ship anywhere in Indonesia.',
            orderStatus: 'I ordered one yesterday. Has it been shipped?',
            reply: 'Hi Budi, your order went out this morning. We’ll send you the tracking number shortly.',
        },
        handoff: 'Passed to the team. An alert went to the fallback number.',
        caption: 'An example conversation in the Relay inbox. Your customers see every reply coming from your own WhatsApp number.',
    },
    steps: {
        heading: 'How Relay works',
        step: 'Step {n}',
        items: {
            connect: {
                title: 'Connect WhatsApp',
                body: 'Scan a QR code from Linked devices in WhatsApp. The number keeps working on your phone as usual.',
            },
            knowledge: {
                title: 'Add your business knowledge',
                body: 'Upload your catalogue, price list or store policies (PDF, Word or PowerPoint), add pages from your website, and write instructions for the agent.',
            },
            replies: {
                title: 'The AI replies',
                body: 'New numbers start in test mode, so the AI only replies to numbers you allow. When its answers look right, turn test mode off and it replies to every customer.',
            },
            team: {
                title: 'Your team takes over',
                body: 'If a question is outside your knowledge or about an order, or the customer asks for a person, the AI stops replying and Relay alerts your team’s fallback number.',
            },
        },
    },
    trust: {
        heading: 'Before you connect your number',
        intro: 'What you should know about the WhatsApp connection, your data and the AI’s answers.',
        whatsapp: {
            title: 'Relay uses an unofficial WhatsApp connection',
            body: 'Relay links your number the way WhatsApp Web does, not through the official WhatsApp Business API. This can break WhatsApp’s terms, and WhatsApp may limit or block the number. You connect at your own risk, so think it over before you connect your main business number. Details are in the <terms>Terms of service</terms>.',
        },
        data: {
            title: 'Your data',
            body: 'Relay stores the messages, contact names and phone numbers of the WhatsApp number you connect, and the documents you upload, so it can show your chats and write replies. To write replies, this content is processed by the AI providers listed in our <privacy>Privacy policy</privacy>. We don’t sell your data. Deleting your workspace in Settings removes it; backups are cleared after a limited time.',
        },
        ai: {
            title: 'AI answers can be wrong',
            body: 'The AI answers from the knowledge you give it, but it can still make mistakes. Check its replies in test mode first, and keep your documents up to date.',
        },
        contact: {
            title: 'Who to contact',
            body: 'Business address: {address}. Phone and WhatsApp: <wa>{phone}</wa>. All contact details are on the <contact>Contact</contact> page.',
        },
    },
    pricing: {
        heading: 'Pricing',
        intro: 'Start on the free plan. A paid plan runs for 30 days from your payment through iPaymu and doesn’t renew automatically. When it ends, your workspace goes back to Starter.',
        free: 'Free',
        signUp: 'Sign up free',
        choose: 'Choose {plan}',
        plans: {
            starter: { tagline: 'Try Relay with one WhatsApp number.' },
            pro: { tagline: 'For small businesses running 1 to 3 numbers.' },
            business: { tagline: 'For businesses with many numbers or locations.' },
        },
        limits: {
            numbers: { one: '{shown} WhatsApp number', other: '{shown} WhatsApp numbers' },
            agents: { one: '{shown} AI agent', other: '{shown} AI agents' },
            conversations: { one: '{shown} conversation a month', other: '{shown} conversations a month' },
            routing: 'Route chats across agents',
            unlimitedNumbers: 'Unlimited WhatsApp numbers',
            unlimitedAgents: 'Unlimited AI agents',
            unlimitedConversations: 'Unlimited conversations',
            everythingInPro: 'Everything in Pro',
        },
    },
    footer: {
        tagline: 'An AI agent for your business WhatsApp',
        label: 'Information',
    },
} satisfies MessageTree;

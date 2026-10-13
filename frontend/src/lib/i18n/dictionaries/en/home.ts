import type { MessageTree } from '@/lib/i18n/types';

// Copy for the public homepage (src/app/page.tsx).
// English is the source of truth: add keys here first, then mirror them in ../id/home.ts.
//
// Every claim here has to match what the product does today: replies come from
// the knowledge the owner adds, new numbers start in test mode and escalation
// stops the AI and alerts the fallback number (backend/internal/broker), paid
// plans are one-off 30-day periods with no auto-renewal
// (backend/internal/billing/store.go), and tool integrations are not shipped
// yet (src/lib/features.ts).
//
// The product mocks (demo, features.*.mock) reuse the app's own wording for
// the same screens (inbox, agents, channels, dashboard dictionaries), so the
// homepage shows the labels an owner will actually meet after signing up.
// They are copied rather than imported so this page doesn't break when an
// app screen rewords a label; keep them in step when that happens.
export const home = {
    nav: {
        label: 'Main',
        howItWorks: 'How it works',
        pricing: 'Pricing',
        signIn: 'Sign in',
    },
    hero: {
        title: 'An AI agent that answers your business WhatsApp',
        body: 'Relay replies to your customers on WhatsApp using the catalogue, prices and store policies you give it. When a customer needs a person, the chat goes to your team, who reply from the Relay inbox.',
        signUp: 'Sign up free',
        note: 'Free for 1 number and 100 conversations a month. No credit card needed.',
    },
    // The example inbox in the hero. Contact, channel and agent names are
    // fixture names kept in page.tsx; the messages are translated so the
    // visitor can read the exchange. {price} is filled in with formatCurrency.
    demo: {
        inbox: 'Inbox',
        today: 'Today',
        yesterday: 'Yesterday',
        team: 'Team',
        handledByTeam: 'Handled by team',
        unread: '{count} unread',
        composer: 'Write a reply…',
        previews: {
            siti: 'How much is shipping to Bandung for 2 shirts?',
            dewi: 'Okay, I’ll make the transfer now.',
            andi: 'Yes, you can pay by bank transfer or QRIS.',
            agus: 'Thank you, the package has arrived.',
            maya: 'Do you have the kawung shirt in XL?',
            rizky: 'Where is your shop?',
            fitri: 'Is there a discount if I buy 3 shirts?',
        },
        messages: {
            question: 'Hi, is the parang batik shirt still available in size L? How much is it?',
            answer: 'Yes, it is. The hand-drawn parang batik shirt in size L is {price}, and we ship anywhere in Indonesia.',
            orderStatus: 'I ordered one yesterday. Has it been shipped?',
            reply: 'Hi Budi, your order went out this morning. We’ll send you the tracking number shortly.',
        },
        handoff: 'Passed to the team. An alert went to the fallback number.',
        caption: 'An example of the Relay inbox; the names and messages are made up. Your customers see every reply coming from your own WhatsApp number.',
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
    features: {
        heading: 'What you get with Relay',
        intro: 'You decide what the AI knows and when it starts replying, then see how it is doing.',
        knowledge: {
            title: 'An agent that knows your business',
            body: 'Write instructions: who the agent is, how it talks and what it should hand over to your team. Then add your catalogue, price list or store policies. The AI reads them every time it replies.',
            points: {
                files: 'PDF, Word, PowerPoint or text files',
                website: 'Pages from your website',
                images: 'Product photos the agent can send to customers',
            },
            mock: {
                description: 'Answers questions about stock, shipping and payment',
                instructionsLabel: 'Instructions',
                instructions: 'You are the WhatsApp admin for Toko Sinar Jaya. Answer politely and briefly. Hand the chat to the team when a customer asks about an order they already placed or wants to talk to a person.',
                documentsLabel: 'Documents',
                documentsHelp: 'The AI answers from what these documents say.',
                docs: {
                    catalogue: 'Batik catalogue 2026',
                    prices: 'Price list and shipping',
                    faq: 'Store FAQ page',
                },
                types: {
                    pdf: 'PDF',
                    word: 'Word',
                    web: 'Web page',
                },
                ready: 'Ready',
            },
            caption: 'An example of an agent’s instructions and documents.',
        },
        testMode: {
            title: 'You decide when the AI starts replying',
            body: 'A new number starts in test mode: the AI only replies to the test numbers you add, such as your own. When its answers look right, turn test mode off and it replies to every customer.',
            points: {
                anytime: 'Turn test mode back on at any time',
                fallback: 'When the AI hands a chat over, Relay sends a WhatsApp alert to your team’s fallback number',
            },
            mock: {
                replies: 'Who replies',
                testMode: 'Test mode',
                on: 'On',
                testModeHint: 'The AI only replies to these test numbers:',
                fallbackLabel: 'Fallback number',
            },
            caption: 'An example of the settings for a connected number.',
        },
        dashboard: {
            title: 'See how the AI is doing',
            body: 'The dashboard shows how many conversations the AI finished on its own, how often it handed a chat to your team and why, and how quickly it replied.',
            points: {
                reasons: 'The most common reasons for a handoff',
                replyTime: 'AI reply time',
                devices: 'The status of each WhatsApp number',
            },
            mock: {
                title: 'AI handling rate',
                description: 'Conversations with a customer message in the last 7 days.',
                caption: '{handled} of {total} finished by the AI without a handoff to your team',
                handled: 'Finished by AI',
                escalated: 'Handed to your team',
                total: 'Total conversations',
                reasonsTitle: 'Most common reasons',
                reasons: {
                    outsideKnowledge: 'Question not covered by your business knowledge',
                    couldNotAnswer: 'The agent couldn’t answer',
                },
            },
            caption: 'An example of the dashboard. The numbers are made up; yours depend on your documents and instructions.',
        },
    },
    // Kinds of business, as illustrations of what customers ask: not customers of Relay.
    useCases: {
        heading: 'For businesses that serve customers on WhatsApp',
        intro: 'A few examples of what customers ask, and where the AI finds the answer.',
        customer: 'Customer',
        items: {
            shop: {
                title: 'Online shop',
                question: 'Are the black sneakers still in stock in size 42?',
                body: 'The AI answers about stock, sizes, prices and shipping from your catalogue. Questions about an order already placed go to your team.',
            },
            catering: {
                title: 'Catering',
                question: 'Can you do boxed rice for 50 people this Saturday?',
                body: 'The AI answers about menus, package prices and minimum orders from your menu. Your instructions can send orders for a date to your team.',
            },
            salon: {
                title: 'Salon',
                question: 'Are you open on Sunday? How much is a creambath?',
                body: 'The AI answers about treatments, prices and opening hours from your price list. Your instructions can send booking requests to your team.',
            },
            workshop: {
                title: 'Motorbike and car workshop',
                question: 'How much is an oil change for an automatic scooter?',
                body: 'The AI answers about service prices, parts and opening hours from your price list. Your instructions can send problems a mechanic needs to check to your team.',
            },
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
    cta: {
        heading: 'Try it in test mode first',
        body: 'Sign up free, connect your WhatsApp number with a QR code, and message it from a test number to see how the AI replies. Customers only get AI replies after you turn test mode off.',
        signUp: 'Sign up free',
        help: 'Questions? Read the <faq>FAQ</faq> or <contact>contact us</contact>.',
    },
    footer: {
        tagline: 'An AI agent for your business WhatsApp',
        label: 'Information',
    },
} satisfies MessageTree;

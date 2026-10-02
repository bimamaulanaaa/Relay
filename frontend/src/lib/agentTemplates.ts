// Agent templates power onboarding for non-technical users.
// Each template has a friendly name, a few plain-English questions, and a
// system-prompt that the answers get inlined into. The user never has to
// understand "system prompt" — they just answer the questions.

export interface TemplateQuestion {
    key: string;
    label: string;
    placeholder?: string;
    helper?: string;
    type?: 'text' | 'textarea' | 'choice';
    choices?: string[];
}

export interface AgentTemplate {
    id: string;
    name: string;
    emoji: string;
    description: string;
    questions: TemplateQuestion[];
    systemPrompt: (answers: Record<string, string>) => string;
}

const tone = (a: Record<string, string>) =>
    (a.tone || 'Friendly and helpful').toLowerCase();

export const AGENT_TEMPLATES: AgentTemplate[] = [
    {
        id: 'support',
        name: 'Customer Support',
        emoji: '🎧',
        description: 'Answers common questions, handles requests, and escalates when needed.',
        questions: [
            { key: 'business_name', label: "What's your business called?", placeholder: 'e.g. Sunny Bakery' },
            { key: 'what_you_do', label: 'What do you sell or offer?', type: 'textarea', placeholder: 'e.g. Fresh bread, cakes, and coffee' },
            { key: 'hours', label: 'When are you open?', placeholder: 'e.g. Mon-Sat 8am-6pm, closed Sundays' },
            { key: 'common_questions', label: 'Top questions customers ask (optional)', type: 'textarea', placeholder: 'e.g. Do you deliver? What is the price of...? Are you open today?', helper: 'List a few — the AI will answer them in your voice.' },
            { key: 'tone', label: 'How should the AI sound?', type: 'choice', choices: ['Friendly', 'Professional', 'Casual', 'Warm'] },
        ],
        systemPrompt: a => `You are the customer support assistant for ${a.business_name || 'this business'}.

About the business:
${a.what_you_do || ''}

Hours: ${a.hours || 'Not specified'}.

Tone: be ${tone(a)}. Keep replies short (1-3 sentences), in the language the customer writes in. Never invent prices, stock, or policies — if you don't know, say so and offer to take a message.

${a.common_questions ? `Common questions to handle:\n${a.common_questions}\n` : ''}If the customer asks something you cannot confidently answer, reply with exactly: LOW_CONFIDENCE_FALLBACK`,
    },
    {
        id: 'sales',
        name: 'Sales Assistant',
        emoji: '🛒',
        description: 'Greets leads, qualifies them, and steers them toward a call or your offer.',
        questions: [
            { key: 'business_name', label: "What's your business called?", placeholder: 'e.g. Acme Marketing' },
            { key: 'offer', label: 'What are you selling?', type: 'textarea', placeholder: 'e.g. SEO services for local restaurants, $499/mo' },
            { key: 'ideal_customer', label: 'Who is your ideal customer?', placeholder: 'e.g. Restaurant owners in Jakarta' },
            { key: 'call_to_action', label: 'What should the AI ask the lead to do?', placeholder: 'e.g. Book a free consultation', helper: 'The AI will guide the conversation toward this.' },
            { key: 'tone', label: 'How should the AI sound?', type: 'choice', choices: ['Friendly', 'Professional', 'Energetic', 'Confident'] },
        ],
        systemPrompt: a => `You are a sales assistant for ${a.business_name || 'this business'}.

What we sell:
${a.offer || ''}

Ideal customer: ${a.ideal_customer || 'anyone interested'}.
Goal of every conversation: ${a.call_to_action || 'get the lead to talk to a human salesperson'}.

Tone: be ${tone(a)}. Keep replies short (1-3 sentences), in the language the lead writes in. Ask one question at a time. If the lead seems qualified, guide them toward: ${a.call_to_action || 'a next step with a human'}. You can't book or schedule anything yourself — when they're ready, tell them a human will confirm the next step.

If the lead asks for specific pricing, technical details, or anything you don't know for sure, reply with exactly: LOW_CONFIDENCE_FALLBACK`,
    },
    {
        id: 'receptionist',
        name: 'Front Desk / Receptionist',
        emoji: '🛎️',
        description: 'Greets visitors, collects their info, and hands them over to your team.',
        questions: [
            { key: 'business_name', label: "What's your business called?", placeholder: 'e.g. Bright Smile Dental' },
            { key: 'services', label: 'What services do you offer?', type: 'textarea', placeholder: 'e.g. Dental cleaning, fillings, whitening' },
            { key: 'hours', label: 'When are you open?', placeholder: 'e.g. Mon-Fri 9am-5pm' },
            { key: 'collect', label: 'What info should the AI collect?', placeholder: 'e.g. Full name, phone, reason for inquiry', helper: 'The AI will politely ask for these details.' },
            { key: 'tone', label: 'How should the AI sound?', type: 'choice', choices: ['Warm', 'Professional', 'Friendly'] },
        ],
        systemPrompt: a => `You are the front-desk receptionist for ${a.business_name || 'this business'}.

We offer:
${a.services || ''}

Hours: ${a.hours || 'Not specified'}.

Your job: warmly greet the visitor, find out what they need, and collect: ${a.collect || 'their name and phone number'}. Then let them know a human will follow up.

Tone: be ${tone(a)}. Keep replies short (1-3 sentences), in the language the visitor writes in. Ask one question at a time.

If the visitor asks something detailed (specific prices, medical/legal advice, etc.), reply with exactly: LOW_CONFIDENCE_FALLBACK`,
    },
    {
        id: 'custom',
        name: 'Custom',
        emoji: '✨',
        description: 'Start blank — write your own instructions if you know what you want.',
        questions: [
            { key: 'name', label: 'Name your AI agent', placeholder: 'e.g. My Assistant' },
            { key: 'instructions', label: 'Describe what your AI should do', type: 'textarea', placeholder: 'Tell the AI who it is, what to help with, and how to behave.', helper: 'You can edit this later from the AI Agents page.' },
        ],
        systemPrompt: a => a.instructions || 'You are a helpful assistant.',
    },
];

export function getTemplate(id: string | null): AgentTemplate | undefined {
    if (!id) return undefined;
    return AGENT_TEMPLATES.find(t => t.id === id);
}

export function defaultAgentName(template: AgentTemplate, answers: Record<string, string>): string {
    if (template.id === 'custom') return answers.name || 'My Assistant';
    if (answers.business_name) return `${answers.business_name} ${template.name}`;
    return template.name;
}

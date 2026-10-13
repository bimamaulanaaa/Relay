// Agent templates power onboarding for non-technical users.
// Each template has a friendly name, a few plain-language questions, and a
// system-prompt that the answers get inlined into. The user never has to
// understand "system prompt" — they just answer the questions.

import { translate } from '@/lib/i18n/translate';
import type { TKey, Vars } from '@/lib/i18n/types';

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
    /**
     * @deprecated Templates no longer carry an emoji (DESIGN.md: no emoji as
     * icons). Always undefined; kept optional only so callers that still read
     * it compile until they drop it.
     */
    emoji?: string;
    description: string;
    questions: TemplateQuestion[];
    systemPrompt: (answers: Record<string, string>) => string;
}

type AgentsKey = TKey<'agents'>;

const tr = (key: AgentsKey, vars?: Vars) => translate(`agents.${key}`, vars);

// Visible text is looked up each time it is read rather than once at module
// load, so callers that read template.name or question.label during render get
// the current UI language without any changes on their side.
function question(spec: {
    key: string;
    label: AgentsKey;
    placeholder?: AgentsKey;
    helper?: AgentsKey;
    type?: TemplateQuestion['type'];
    choices?: string[];
}): TemplateQuestion {
    const { label, placeholder, helper, ...rest } = spec;
    return {
        ...rest,
        get label() { return tr(label); },
        get placeholder() { return placeholder && tr(placeholder); },
        get helper() { return helper && tr(helper); },
    };
}

// Choice values stay English: they are stored as answers and written into the
// English system prompt. Only the label a choice is shown with is translated.
const CHOICE_KEYS: Record<string, AgentsKey> = {
    Friendly: 'templates.tones.friendly',
    Professional: 'templates.tones.professional',
    Casual: 'templates.tones.casual',
    Warm: 'templates.tones.warm',
    Energetic: 'templates.tones.energetic',
    Confident: 'templates.tones.confident',
};

export function choiceLabel(choice: string): string {
    const key = CHOICE_KEYS[choice];
    return key ? tr(key) : choice;
}

const tone = (a: Record<string, string>) =>
    (a.tone || 'Friendly and helpful').toLowerCase();

export const AGENT_TEMPLATES: AgentTemplate[] = [
    {
        id: 'support',
        get name() { return tr('templates.support.name'); },
        get description() { return tr('templates.support.description'); },
        questions: [
            question({ key: 'business_name', label: 'templates.support.businessName.label', placeholder: 'templates.support.businessName.placeholder' }),
            question({ key: 'what_you_do', label: 'templates.support.whatYouDo.label', type: 'textarea', placeholder: 'templates.support.whatYouDo.placeholder' }),
            question({ key: 'hours', label: 'templates.support.hours.label', placeholder: 'templates.support.hours.placeholder' }),
            question({ key: 'common_questions', label: 'templates.support.commonQuestions.label', type: 'textarea', placeholder: 'templates.support.commonQuestions.placeholder', helper: 'templates.support.commonQuestions.helper' }),
            question({ key: 'tone', label: 'templates.support.tone.label', type: 'choice', choices: ['Friendly', 'Professional', 'Casual', 'Warm'] }),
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
        get name() { return tr('templates.sales.name'); },
        get description() { return tr('templates.sales.description'); },
        questions: [
            question({ key: 'business_name', label: 'templates.sales.businessName.label', placeholder: 'templates.sales.businessName.placeholder' }),
            question({ key: 'offer', label: 'templates.sales.offer.label', type: 'textarea', placeholder: 'templates.sales.offer.placeholder' }),
            question({ key: 'ideal_customer', label: 'templates.sales.idealCustomer.label', placeholder: 'templates.sales.idealCustomer.placeholder' }),
            question({ key: 'call_to_action', label: 'templates.sales.callToAction.label', placeholder: 'templates.sales.callToAction.placeholder', helper: 'templates.sales.callToAction.helper' }),
            question({ key: 'tone', label: 'templates.sales.tone.label', type: 'choice', choices: ['Friendly', 'Professional', 'Energetic', 'Confident'] }),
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
        get name() { return tr('templates.receptionist.name'); },
        get description() { return tr('templates.receptionist.description'); },
        questions: [
            question({ key: 'business_name', label: 'templates.receptionist.businessName.label', placeholder: 'templates.receptionist.businessName.placeholder' }),
            question({ key: 'services', label: 'templates.receptionist.services.label', type: 'textarea', placeholder: 'templates.receptionist.services.placeholder' }),
            question({ key: 'hours', label: 'templates.receptionist.hours.label', placeholder: 'templates.receptionist.hours.placeholder' }),
            question({ key: 'collect', label: 'templates.receptionist.collect.label', placeholder: 'templates.receptionist.collect.placeholder', helper: 'templates.receptionist.collect.helper' }),
            question({ key: 'tone', label: 'templates.receptionist.tone.label', type: 'choice', choices: ['Warm', 'Professional', 'Friendly'] }),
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
        get name() { return tr('templates.custom.name'); },
        get description() { return tr('templates.custom.description'); },
        questions: [
            question({ key: 'name', label: 'templates.custom.agentName.label', placeholder: 'templates.custom.agentName.placeholder' }),
            question({ key: 'instructions', label: 'templates.custom.instructions.label', type: 'textarea', placeholder: 'templates.custom.instructions.placeholder', helper: 'templates.custom.instructions.helper' }),
        ],
        systemPrompt: a => a.instructions || 'You are a helpful assistant.',
    },
];

export function getTemplate(id: string | null): AgentTemplate | undefined {
    if (!id) return undefined;
    return AGENT_TEMPLATES.find(t => t.id === id);
}

export function defaultAgentName(template: AgentTemplate, answers: Record<string, string>): string {
    if (template.id === 'custom') return answers.name || tr('defaults.agentName');
    if (answers.business_name) return tr('templates.defaultName', { business: answers.business_name, role: template.name });
    return template.name;
}

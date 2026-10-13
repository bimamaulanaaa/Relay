import type { MessageTree } from '@/lib/i18n/types';

// Public info pages (src/app/privacy, terms, refund, faq, contact).
// English is the source of truth: add keys here first, then mirror them in ../id/legal.ts.
// One key per paragraph or list item so legal text can be reviewed clause by clause.
// Company name, emails, phone, address and jurisdiction stay in the pages and
// arrive as {placeholders}; <tags> are rendered by t.rich (bold text and links).
export const legal = {
    footer: {
        // Accessible name of the footer navigation shared by these pages (same word as the homepage footer).
        label: 'Information',
    },
    privacy: {
        meta: {
            title: 'Privacy policy · Relay',
            description: 'How Relay collects, uses, and protects your data.',
        },
        title: 'Privacy policy',
        intro: 'This Privacy Policy explains how {company} (“Relay,” “we,” “us”) collects, uses, shares, and protects information when you use the Relay application and related services (the “Service”). Relay is a WhatsApp CRM that uses AI to help businesses reply to their customers.',
        // Shown instead of intro while the operator's name is still just "Relay" (COMPANY in the page),
        // so the first sentence doesn't read "Relay (“Relay,” …)". Same clause, operator named once.
        introWithoutOperator: 'This Privacy Policy explains how Relay (“we,” “us”) collects, uses, shares, and protects information when you use the Relay application and related services (the “Service”). Relay is a WhatsApp CRM that uses AI to help businesses reply to their customers.',
        collect: {
            heading: 'Information we collect',
            account: '<strong>Account information.</strong> Your name and email address, provided through Firebase Authentication when you register or sign in with Google.',
            workspace: '<strong>Workspace & billing data.</strong> Your workspace settings, subscription tier, and payment status. Payments are processed by our payment provider (iPaymu); we do not store your card or bank details.',
            whatsapp: '<strong>WhatsApp conversation data.</strong> When you connect a WhatsApp number, we process the messages, contact names, and phone numbers exchanged through that number so the Service can display conversations and generate AI replies.',
            knowledge: '<strong>Knowledge base content.</strong> Documents and text you upload to train your AI agent.',
            google: '<strong>Google Workspace data (optional).</strong> If you connect Google tools (Gmail, Sheets, Docs, Drive), we access only the data covered by the scopes you approve, and only to perform actions you or your AI agent request.',
            usage: '<strong>Usage & technical data.</strong> Log data such as timestamps, IP addresses, and error diagnostics needed to operate and secure the Service.',
        },
        use: {
            heading: 'How we use information',
            provide: 'To provide, operate, and maintain the Service, including generating AI replies and routing conversations.',
            authenticate: 'To authenticate you and secure your workspace.',
            subscriptions: 'To process subscriptions and enforce plan limits.',
            communicate: 'To communicate with you about your account and important changes.',
            abuse: 'To detect, prevent, and address abuse, security incidents, and technical issues.',
        },
        googleData: {
            heading: 'Google user data',
            body: "Relay's use and transfer of information received from Google APIs adheres to the <policy>Google API Services User Data Policy</policy>, including the Limited Use requirements. We only request the scopes needed for features you enable, we do not use Google Workspace data for advertising, and we do not sell it or transfer it to third parties except as needed to provide the Service, comply with law, or with your consent. You can revoke Relay's access at any time from your <permissions>Google Account permissions</permissions>.",
        },
        sharing: {
            heading: 'Sub-processors & sharing',
            intro: 'We share data with service providers who process it on our behalf, under contract, solely to run the Service:',
            firebase: '<strong>Google Firebase</strong> — authentication.',
            openai: '<strong>OpenRouter / OpenAI</strong> — generating AI replies and embeddings from your conversation and knowledge-base content.',
            llamacloud: '<strong>LlamaCloud</strong> — parsing documents you upload.',
            ipaymu: '<strong>iPaymu</strong> — payment processing.',
            aws: '<strong>Amazon Web Services</strong> — cloud hosting and storage.',
            whatsapp: "Connecting WhatsApp relies on an unofficial WhatsApp gateway; message data necessarily transits WhatsApp's systems, which are governed by WhatsApp's own policies. We do not sell your personal data.",
        },
        retention: {
            heading: 'Data retention & deletion',
            body: 'We retain your data for as long as your workspace is active. Deleting your workspace from Settings removes your workspace data, including conversations and knowledge base content, and deletes your authentication record. Backups and logs may persist for a limited period before being overwritten.',
        },
        security: {
            heading: 'Security',
            body: 'We use industry-standard measures to protect your data, including encryption in transit and encryption of stored OAuth tokens. No method of transmission or storage is completely secure, and we cannot guarantee absolute security.',
        },
        rights: {
            heading: 'Your rights',
            body: 'Depending on your location, you may have rights to access, correct, export, or delete your personal data. You can exercise many of these directly in the app, or by contacting us.',
        },
        changes: {
            heading: 'Changes to this policy',
            body: 'We may update this Privacy Policy from time to time. Material changes will be reflected by the “Last updated” date above.',
        },
        contact: {
            heading: 'Contact',
            body: 'Questions about this policy or your data? Contact us at <mail>{email}</mail>. This Service is operated from {jurisdiction}.',
        },
    },
    terms: {
        meta: {
            title: 'Terms of service · Relay',
            description: 'The terms governing your use of Relay.',
        },
        title: 'Terms of service',
        intro: 'These Terms of Service (“Terms”) govern your access to and use of the Relay application and related services (the “Service”) provided by {company} (“Relay,” “we,” “us”). By creating a workspace or using the Service, you agree to these Terms.',
        // See privacy.introWithoutOperator.
        introWithoutOperator: 'These Terms of Service (“Terms”) govern your access to and use of the Relay application and related services (the “Service”) provided by Relay (“we,” “us”). By creating a workspace or using the Service, you agree to these Terms.',
        service: {
            heading: 'The Service',
            body: 'Relay is a WhatsApp CRM that uses AI to help you reply to customers, connect a WhatsApp number, build a knowledge base, and optionally integrate third-party tools. Features and limits depend on your subscription plan.',
        },
        accounts: {
            heading: 'Accounts',
            body: 'You must provide accurate information and keep your credentials secure. You are responsible for all activity under your workspace. You must be legally able to enter into these Terms and use the Service in compliance with all applicable laws.',
        },
        whatsapp: {
            heading: 'WhatsApp connection',
            body: "Relay connects to WhatsApp through an <strong>unofficial</strong> multi-device gateway rather than the official WhatsApp Business API. Use of unofficial access may violate WhatsApp's terms and can result in your number being rate-limited, blocked, or banned. You connect a WhatsApp number at your own risk, and you are responsible for how you message your contacts, including obtaining any consent required by law.",
        },
        ai: {
            heading: 'AI-generated content',
            body: 'Replies are generated by automated AI models and may be inaccurate, incomplete, or inappropriate. You are responsible for reviewing AI behavior, configuring hand-off to a human where needed, and for all messages sent from your workspace. The Service is provided as a tool and does not constitute professional advice.',
        },
        acceptableUse: {
            heading: 'Acceptable use',
            spam: 'No spam, unsolicited bulk messaging, or unlawful, harmful, or fraudulent content.',
            harassment: 'No harassment, hate speech, or messaging that violates the rights of others.',
            disruption: 'No attempts to disrupt, reverse-engineer, or gain unauthorized access to the Service.',
            compliance: "Comply with WhatsApp's policies and all applicable messaging and privacy laws.",
        },
        payment: {
            heading: 'Subscriptions & payment',
            body: 'Paid plans are billed through our payment provider (iPaymu) on a recurring basis until cancelled. Plan limits (such as the number of WhatsApp numbers and agents) are enforced by the Service. Fees are stated in the app and may change with notice. Except where required by law, payments are non-refundable.',
        },
        termination: {
            heading: 'Termination',
            body: 'You may stop using the Service and delete your workspace at any time. We may suspend or terminate access if you violate these Terms or create risk or legal exposure for us or the Service. Deleting your workspace removes your data as described in the <privacy>Privacy Policy</privacy>.',
        },
        disclaimers: {
            heading: 'Disclaimers',
            body: 'The Service is provided “as is” and “as available” without warranties of any kind, whether express or implied, including fitness for a particular purpose and non-infringement. We do not warrant that the Service will be uninterrupted, error-free, or that messages will always be delivered.',
        },
        liability: {
            heading: 'Limitation of liability',
            body: 'To the maximum extent permitted by law, Relay will not be liable for any indirect, incidental, special, consequential, or punitive damages, or for lost profits, revenue, data, or goodwill, arising out of or related to your use of the Service. Our total liability for any claim will not exceed the amount you paid us in the three months preceding the claim.',
        },
        changes: {
            heading: 'Changes to these Terms',
            body: 'We may update these Terms from time to time. Material changes will be reflected by the “Last updated” date above; continued use of the Service constitutes acceptance.',
        },
        law: {
            heading: 'Governing law & contact',
            body: 'These Terms are governed by the laws of {jurisdiction}, without regard to conflict-of-law rules. Questions? Contact us at <mail>{email}</mail>.',
        },
    },
    refund: {
        meta: {
            title: 'Refund policy · Relay',
            description: 'How refunds and cancellations work for Relay subscriptions.',
        },
        title: 'Refund policy',
        intro: 'This Refund Policy explains how billing, cancellations, and refunds work for paid subscriptions to Relay, operated by {company}. It should be read together with our <terms>Terms of Service</terms>.',
        // See privacy.introWithoutOperator.
        introWithoutOperator: 'This Refund Policy explains how billing, cancellations, and refunds work for paid subscriptions to Relay. It should be read together with our <terms>Terms of Service</terms>.',
        billing: {
            heading: 'Subscriptions & billing',
            body: 'Relay offers a free Starter plan and paid plans (Pro and Business) billed on a recurring basis through our payment provider, iPaymu. By subscribing to a paid plan you authorise recurring charges until you cancel.',
        },
        general: {
            heading: 'General policy',
            nonRefundable: 'Paid subscription fees are <strong>generally non-refundable</strong>, including for partial billing periods and unused time.',
            cancel: 'You can cancel at any time. Cancelling stops future charges; your plan stays active until the end of the current billing period, after which it reverts to the free Starter plan.',
            free: 'The free Starter plan involves no charge and therefore no refund.',
        },
        eligible: {
            heading: 'When we do issue refunds',
            intro: 'We will refund a payment in cases such as:',
            duplicate: '<strong>Duplicate or accidental charges</strong> — you were billed more than once for the same period.',
            billingError: '<strong>Billing errors</strong> — you were charged an incorrect amount due to our mistake.',
            serviceFailure: '<strong>Service failure attributable to us</strong> — a paid feature was unavailable for a sustained period because of a fault on our side and we could not resolve it.',
            requiredByLaw: 'Any case where a refund is <strong>required by applicable law</strong>, including Indonesian consumer-protection rules.',
            exclusions: 'Refunds are not provided for issues outside our control, including WhatsApp rate-limiting, suspension or banning of your number (Relay uses an unofficial WhatsApp gateway — see the <terms>Terms</terms>), incorrect information supplied by your AI agent, or your decision to stop using the Service.',
        },
        request: {
            heading: 'How to request a refund',
            body: 'Email <mail>{email}</mail> within {days} days of the charge, from the email address on your account, including your workspace name and the transaction reference. We review each request and respond with a decision.',
        },
        processing: {
            heading: 'Processing',
            body: 'Approved refunds are returned to the original payment method via iPaymu. The time to appear depends on your bank or payment channel, typically several business days.',
        },
        changes: {
            heading: 'Changes',
            body: 'We may update this policy from time to time; the “Last updated” date above reflects the current version.',
        },
        contact: {
            heading: 'Contact',
            body: 'Questions about billing or refunds? Contact <mail>{email}</mail>. This Service is operated from {jurisdiction}.',
        },
    },
    faq: {
        meta: {
            title: 'FAQ · Relay',
            description: 'Frequently asked questions about Relay — the WhatsApp CRM with an AI agent.',
        },
        title: 'Frequently asked questions',
        intro: 'Short answers to the questions we hear most. Still stuck? Reach us at <mail>{email}</mail>.',
        items: {
            whatIsRelay: {
                question: 'What is Relay?',
                answer: 'Relay is a WhatsApp CRM with an AI agent. It replies to your customers on WhatsApp automatically, using your own knowledge base, and hands the conversation to your team when a human is needed.',
            },
            officialApi: {
                question: 'Do I need the official WhatsApp Business API?',
                answer: 'No. Relay links your regular WhatsApp number as a linked device, the same way WhatsApp Web does, through an unofficial connection. You just scan a QR code. Note that unofficial access can lead to your number being limited or blocked; you connect at your own risk (see our <terms>terms of service</terms>).',
            },
            aiKnowledge: {
                question: 'How does the AI know what to say?',
                answer: 'You give your agent a knowledge base — documents, price lists, FAQs — and set its tone. The AI answers from that material, so its replies are based on your business’s real information. AI can still make mistakes, so check its replies from time to time.',
            },
            humanTakeover: {
                question: 'Can I take over a conversation from the AI?',
                answer: 'Yes. The AI handles routine messages and stops replying when a customer needs a person. Relay alerts your fallback number, and you reply from the Relay inbox.',
            },
            dataSafety: {
                question: 'Is my data safe?',
                answer: 'We encrypt data in transit and only share it with the service providers needed to run Relay. See our <privacy>privacy policy</privacy> for the full picture, including how to delete your workspace and data.',
            },
            pricing: {
                question: 'How much does it cost?',
                answer: 'There’s a free Starter plan (no card required), plus paid Pro and Business plans with higher limits and routing chats across several agents. Tool integrations are coming soon. Current prices are on our <pricing>homepage</pricing>, and you can upgrade from inside the app.',
            },
            // Must match home.pricing.intro: paid plans are one-off 30-day periods
            // (backend/internal/billing/store.go), so there is no renewal to cancel.
            renewal: {
                question: 'Do paid plans renew automatically?',
                answer: 'No. A paid plan runs for 30 days from your payment and doesn’t renew automatically, so you never need to cancel. When it ends, your workspace goes back to Starter. See the <refund>refund policy</refund> for refunds.',
            },
            connectWhatsapp: {
                question: 'How do I connect WhatsApp?',
                answer: 'From the app, open Channels and connect WhatsApp, then scan the QR code with your phone. Once linked, your number stays connected, even when our servers restart.',
            },
            languages: {
                question: 'Which languages does it support?',
                answer: 'The AI replies in the language your customers use and in the tone you configure — it works naturally in Bahasa Indonesia, English, and more.',
            },
            help: {
                question: 'How do I get help?',
                answer: 'Email <mail>{email}</mail> and we’ll get back to you.',
            },
        },
    },
    contact: {
        meta: {
            title: 'Contact · Relay',
            description: 'How to reach Relay — email, phone, and business address.',
        },
        // Same word as the footer link (common links.contact) and the meta title: one destination, one label.
        title: 'Contact',
        intro: 'Have a question about Relay, your account, or billing? Reach us through any of the channels below and we’ll get back to you.',
        email: {
            heading: 'Email',
        },
        phone: {
            heading: 'Phone / WhatsApp',
            chat: 'Chat on WhatsApp',
        },
        address: {
            heading: 'Business address',
        },
    },
} satisfies MessageTree;

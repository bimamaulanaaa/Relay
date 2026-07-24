import type { Metadata } from 'next';
import LegalPage from '@/components/LegalPage';

const CONTACT_EMAIL = '[support@yourdomain.com]';
const LAST_UPDATED = '24 July 2026';

export const metadata: Metadata = {
    title: 'FAQ · Relay',
    description: 'Frequently asked questions about Relay — the WhatsApp CRM with an AI agent.',
};

export default function FAQ() {
    return (
        <LegalPage title="Frequently Asked Questions" lastUpdated={LAST_UPDATED}>
            <p>Short answers to the questions we hear most. Still stuck? Reach us at{' '}
                <a href={`mailto:${CONTACT_EMAIL}`}>{CONTACT_EMAIL}</a>.
            </p>

            <h2>What is Relay?</h2>
            <p>
                Relay is a WhatsApp CRM with an AI agent. It replies to your customers on WhatsApp
                automatically, using your own knowledge base, and hands the conversation to your team when
                a human is needed.
            </p>

            <h2>Do I need the official WhatsApp Business API?</h2>
            <p>
                No. Relay connects your regular WhatsApp number through an unofficial multi-device gateway —
                you just scan a QR code. Note that unofficial access can lead to rate-limiting or blocking
                of your number; you connect at your own risk (see our <a href="/terms">Terms</a>).
            </p>

            <h2>How does the AI know what to say?</h2>
            <p>
                You give your agent a knowledge base — documents, price lists, FAQs — and set its tone.
                The AI answers from that material rather than making things up, so replies stay grounded in
                your business’s real information.
            </p>

            <h2>Can a human take over a conversation?</h2>
            <p>
                Yes. The AI handles routine messages and can hand off to your team at any time. Your whole
                team works from one shared, live WhatsApp inbox.
            </p>

            <h2>Is my data safe?</h2>
            <p>
                We use encryption in transit, store OAuth tokens encrypted, and only share data with the
                service providers needed to run Relay. See our <a href="/privacy">Privacy Policy</a> for
                the full picture, including how to delete your workspace and data.
            </p>

            <h2>How much does it cost?</h2>
            <p>
                There’s a free Starter plan (no card required), plus paid Pro and Business plans with higher
                limits and premium features such as voice, tools, and integrations. You can see current
                pricing and upgrade inside the app.
            </p>

            <h2>Can I cancel anytime?</h2>
            <p>
                Yes. Cancelling stops future billing; your plan stays active until the end of the current
                period, then reverts to Starter. See the <a href="/refund">Refund Policy</a> for details.
            </p>

            <h2>How do I connect WhatsApp?</h2>
            <p>
                From the app, open Channels and connect WhatsApp, then scan the QR code with your phone.
                Your pairing stays connected across restarts.
            </p>

            <h2>Which languages does it support?</h2>
            <p>
                The AI replies in the language your customers use and in the tone you configure — it works
                naturally in Bahasa Indonesia, English, and more.
            </p>

            <h2>How do I get help?</h2>
            <p>
                Email <a href={`mailto:${CONTACT_EMAIL}`}>{CONTACT_EMAIL}</a> and we’ll get back to you.
            </p>
        </LegalPage>
    );
}

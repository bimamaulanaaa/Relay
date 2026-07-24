import type { Metadata } from 'next';
import LegalPage from '@/components/LegalPage';

// ⚠️ Fill these in before relying on this page publicly. Replace the bracketed
// placeholders with your real legal entity, jurisdiction, and contact address.
const COMPANY = '[Relay — your registered legal entity]';
const CONTACT_EMAIL = '[billing@yourdomain.com]';
const JURISDICTION = '[Indonesia]';
const REQUEST_WINDOW = '14 days';
const LAST_UPDATED = '24 July 2026';

export const metadata: Metadata = {
    title: 'Refund Policy · Relay',
    description: 'How refunds and cancellations work for Relay subscriptions.',
};

export default function RefundPolicy() {
    return (
        <LegalPage title="Refund Policy" lastUpdated={LAST_UPDATED}>
            <p>
                This Refund Policy explains how billing, cancellations, and refunds work for paid
                subscriptions to Relay, operated by {COMPANY}. It should be read together with our{' '}
                <a href="/terms">Terms of Service</a>.
            </p>

            <h2>Subscriptions &amp; billing</h2>
            <p>
                Relay offers a free Starter plan and paid plans (Pro and Business) billed on a recurring
                basis through our payment provider, iPaymu. By subscribing to a paid plan you authorise
                recurring charges until you cancel.
            </p>

            <h2>General policy</h2>
            <ul>
                <li>Paid subscription fees are <strong>generally non-refundable</strong>, including for partial billing periods and unused time.</li>
                <li>You can cancel at any time. Cancelling stops future charges; your plan stays active until the end of the current billing period, after which it reverts to the free Starter plan.</li>
                <li>The free Starter plan involves no charge and therefore no refund.</li>
            </ul>

            <h2>When we do issue refunds</h2>
            <p>We will refund a payment in cases such as:</p>
            <ul>
                <li><strong>Duplicate or accidental charges</strong> — you were billed more than once for the same period.</li>
                <li><strong>Billing errors</strong> — you were charged an incorrect amount due to our mistake.</li>
                <li><strong>Service failure attributable to us</strong> — a paid feature was unavailable for a sustained period because of a fault on our side and we could not resolve it.</li>
                <li>Any case where a refund is <strong>required by applicable law</strong>, including Indonesian consumer-protection rules.</li>
            </ul>
            <p>
                Refunds are not provided for issues outside our control, including WhatsApp rate-limiting,
                suspension or banning of your number (Relay uses an unofficial WhatsApp gateway — see the{' '}
                <a href="/terms">Terms</a>), incorrect information supplied by your AI agent, or your
                decision to stop using the Service.
            </p>

            <h2>How to request a refund</h2>
            <p>
                Email <a href={`mailto:${CONTACT_EMAIL}`}>{CONTACT_EMAIL}</a> within {REQUEST_WINDOW} of the
                charge, from the email address on your account, including your workspace name and the
                transaction reference. We review each request and respond with a decision.
            </p>

            <h2>Processing</h2>
            <p>
                Approved refunds are returned to the original payment method via iPaymu. The time to appear
                depends on your bank or payment channel, typically several business days.
            </p>

            <h2>Changes</h2>
            <p>
                We may update this policy from time to time; the &ldquo;Last updated&rdquo; date above
                reflects the current version.
            </p>

            <h2>Contact</h2>
            <p>
                Questions about billing or refunds? Contact{' '}
                <a href={`mailto:${CONTACT_EMAIL}`}>{CONTACT_EMAIL}</a>. This Service is operated from {JURISDICTION}.
            </p>
        </LegalPage>
    );
}

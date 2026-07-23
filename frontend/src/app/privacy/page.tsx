import type { Metadata } from 'next';
import LegalPage from '@/components/LegalPage';

// ⚠️ Fill these in before relying on this page publicly (and for Google OAuth
// verification). Replace the bracketed placeholders with your real legal entity,
// jurisdiction, and a monitored contact address.
const COMPANY = '[Relay — your registered legal entity]';
const CONTACT_EMAIL = '[privacy@yourdomain.com]';
const JURISDICTION = '[Indonesia]';
const LAST_UPDATED = '23 July 2026';

export const metadata: Metadata = {
    title: 'Privacy Policy · Relay',
    description: 'How Relay collects, uses, and protects your data.',
};

export default function PrivacyPolicy() {
    return (
        <LegalPage title="Privacy Policy" lastUpdated={LAST_UPDATED}>
            <p>
                This Privacy Policy explains how {COMPANY} (&ldquo;Relay,&rdquo; &ldquo;we,&rdquo;
                &ldquo;us&rdquo;) collects, uses, shares, and protects information when you use the
                Relay application and related services (the &ldquo;Service&rdquo;). Relay is a WhatsApp
                CRM that uses AI to help businesses reply to their customers.
            </p>

            <h2>Information we collect</h2>
            <ul>
                <li><strong>Account information.</strong> Your name and email address, provided through Firebase Authentication when you register or sign in with Google.</li>
                <li><strong>Workspace &amp; billing data.</strong> Your workspace settings, subscription tier, and payment status. Payments are processed by our payment provider (iPaymu); we do not store your card or bank details.</li>
                <li><strong>WhatsApp conversation data.</strong> When you connect a WhatsApp number, we process the messages, contact names, and phone numbers exchanged through that number so the Service can display conversations and generate AI replies.</li>
                <li><strong>Knowledge base content.</strong> Documents and text you upload to train your AI agent.</li>
                <li><strong>Google Workspace data (optional).</strong> If you connect Google tools (Gmail, Sheets, Docs, Drive), we access only the data covered by the scopes you approve, and only to perform actions you or your AI agent request.</li>
                <li><strong>Usage &amp; technical data.</strong> Log data such as timestamps, IP addresses, and error diagnostics needed to operate and secure the Service.</li>
            </ul>

            <h2>How we use information</h2>
            <ul>
                <li>To provide, operate, and maintain the Service, including generating AI replies and routing conversations.</li>
                <li>To authenticate you and secure your workspace.</li>
                <li>To process subscriptions and enforce plan limits.</li>
                <li>To communicate with you about your account and important changes.</li>
                <li>To detect, prevent, and address abuse, security incidents, and technical issues.</li>
            </ul>

            <h2>Google user data</h2>
            <p>
                Relay&apos;s use and transfer of information received from Google APIs adheres to the
                {' '}<a href="https://developers.google.com/terms/api-services-user-data-policy" target="_blank" rel="noopener noreferrer">Google API Services User Data Policy</a>,
                including the Limited Use requirements. We only request the scopes needed for features
                you enable, we do not use Google Workspace data for advertising, and we do not sell it or
                transfer it to third parties except as needed to provide the Service, comply with law, or
                with your consent. You can revoke Relay&apos;s access at any time from your
                {' '}<a href="https://myaccount.google.com/permissions" target="_blank" rel="noopener noreferrer">Google Account permissions</a>.
            </p>

            <h2>Sub-processors &amp; sharing</h2>
            <p>We share data with service providers who process it on our behalf, under contract, solely to run the Service:</p>
            <ul>
                <li><strong>Google Firebase</strong> — authentication.</li>
                <li><strong>OpenRouter / OpenAI</strong> — generating AI replies and embeddings from your conversation and knowledge-base content.</li>
                <li><strong>LlamaCloud</strong> — parsing documents you upload.</li>
                <li><strong>iPaymu</strong> — payment processing.</li>
                <li><strong>Amazon Web Services</strong> — cloud hosting and storage.</li>
            </ul>
            <p>
                Connecting WhatsApp relies on an unofficial WhatsApp gateway; message data necessarily
                transits WhatsApp&apos;s systems, which are governed by WhatsApp&apos;s own policies. We do
                not sell your personal data.
            </p>

            <h2>Data retention &amp; deletion</h2>
            <p>
                We retain your data for as long as your workspace is active. Deleting your workspace from
                Settings removes your tenant data, including conversations and knowledge base content, and
                deletes your authentication record. Backups and logs may persist for a limited period before
                being overwritten.
            </p>

            <h2>Security</h2>
            <p>
                We use industry-standard measures to protect your data, including encryption in transit and
                encryption of stored OAuth tokens. No method of transmission or storage is completely secure,
                and we cannot guarantee absolute security.
            </p>

            <h2>Your rights</h2>
            <p>
                Depending on your location, you may have rights to access, correct, export, or delete your
                personal data. You can exercise many of these directly in the app, or by contacting us.
            </p>

            <h2>Changes to this policy</h2>
            <p>
                We may update this Privacy Policy from time to time. Material changes will be reflected by the
                &ldquo;Last updated&rdquo; date above.
            </p>

            <h2>Contact</h2>
            <p>
                Questions about this policy or your data? Contact us at{' '}
                <a href={`mailto:${CONTACT_EMAIL}`}>{CONTACT_EMAIL}</a>. This Service is operated from {JURISDICTION}.
            </p>
        </LegalPage>
    );
}

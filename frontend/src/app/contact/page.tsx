import type { Metadata } from 'next';
import LegalPage from '@/components/LegalPage';

const EMAIL = 'bimamaulana063@gmail.com';
const PHONE_DISPLAY = '+62 851-3563-7931';
const PHONE_E164 = '+6285135637931';
const WHATSAPP = '6285135637931';
const ADDRESS = 'Jl. Cilenggang II, Cilenggang, Kec. Serpong, Kota Tangerang Selatan, Banten 15310';
const LAST_UPDATED = '24 July 2026';

export const metadata: Metadata = {
    title: 'Contact · Relay',
    description: 'How to reach Relay — email, phone, and business address.',
};

export default function Contact() {
    return (
        <LegalPage title="Contact Us" lastUpdated={LAST_UPDATED}>
            <p>
                Have a question about Relay, your account, or billing? Reach us through any of the channels
                below and we’ll get back to you.
            </p>

            <h2>Email</h2>
            <p><a href={`mailto:${EMAIL}`}>{EMAIL}</a></p>

            <h2>Phone / WhatsApp</h2>
            <p>
                <a href={`tel:${PHONE_E164}`}>{PHONE_DISPLAY}</a>{' '}
                (<a href={`https://wa.me/${WHATSAPP}`} target="_blank" rel="noopener noreferrer">chat on WhatsApp</a>)
            </p>

            <h2>Business address</h2>
            <p>{ADDRESS}</p>
        </LegalPage>
    );
}

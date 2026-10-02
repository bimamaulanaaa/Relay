import type { Metadata } from 'next';
import LegalPage from '@/components/LegalPage';
import { getFormatters, getT } from '@/lib/i18n/server';

const EMAIL = 'bimamaulana063@gmail.com';
const PHONE_DISPLAY = '+62 851-3563-7931';
const PHONE_E164 = '+6285135637931';
const WHATSAPP = '6285135637931';
const ADDRESS = 'Jl. Suka Makmur No. 30 LK V, Medan, Sumatera Utara 20146';
// Local midnight, so the date never shows as the day before west of UTC.
const LAST_UPDATED = new Date(2026, 6, 24);

export async function generateMetadata(): Promise<Metadata> {
    const t = await getT('legal');
    return {
        title: t('contact.meta.title'),
        description: t('contact.meta.description'),
    };
}

export default async function Contact() {
    const t = await getT('legal');
    const { formatDate } = await getFormatters();

    return (
        <LegalPage title={t('contact.title')} lastUpdated={formatDate(LAST_UPDATED)}>
            <p>{t('contact.intro')}</p>

            <h2>{t('contact.email.heading')}</h2>
            <p><a href={`mailto:${EMAIL}`}>{EMAIL}</a></p>

            <h2>{t('contact.phone.heading')}</h2>
            <p>
                {t.rich('contact.phone.line', {
                    phone: PHONE_DISPLAY,
                    tel: chunks => <a href={`tel:${PHONE_E164}`}>{chunks}</a>,
                    chat: chunks => (
                        <a href={`https://wa.me/${WHATSAPP}`} target="_blank" rel="noopener noreferrer">{chunks}</a>
                    ),
                })}
            </p>

            <h2>{t('contact.address.heading')}</h2>
            <p>{ADDRESS}</p>
        </LegalPage>
    );
}

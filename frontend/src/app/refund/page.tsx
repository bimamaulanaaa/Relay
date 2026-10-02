import type { Metadata } from 'next';
import type { ReactNode } from 'react';
import LegalPage from '@/components/LegalPage';
import { getFormatters, getT } from '@/lib/i18n/server';

// ⚠️ Fill these in before relying on this page publicly. Replace the bracketed
// placeholders with your real legal entity, jurisdiction, and contact address.
const COMPANY = 'Relay';
const CONTACT_EMAIL = 'bimamaulana063@gmail.com';
const JURISDICTION = 'Indonesia';
const REQUEST_WINDOW_DAYS = 14;
// Local midnight, so the date never shows as the day before west of UTC.
const LAST_UPDATED = new Date(2026, 6, 24);

export async function generateMetadata(): Promise<Metadata> {
    const t = await getT('legal');
    return {
        title: t('refund.meta.title'),
        description: t('refund.meta.description'),
    };
}

const strong = (chunks: ReactNode) => <strong>{chunks}</strong>;
const termsLink = (chunks: ReactNode) => <a href="/terms">{chunks}</a>;
const mailLink = (chunks: ReactNode) => <a href={`mailto:${CONTACT_EMAIL}`}>{chunks}</a>;

export default async function RefundPolicy() {
    const t = await getT('legal');
    const { formatDate } = await getFormatters();

    return (
        <LegalPage title={t('refund.title')} lastUpdated={formatDate(LAST_UPDATED)}>
            <p>{t.rich('refund.intro', { company: COMPANY, terms: termsLink })}</p>

            <h2>{t('refund.billing.heading')}</h2>
            <p>{t('refund.billing.body')}</p>

            <h2>{t('refund.general.heading')}</h2>
            <ul>
                <li>{t.rich('refund.general.nonRefundable', { strong })}</li>
                <li>{t('refund.general.cancel')}</li>
                <li>{t('refund.general.free')}</li>
            </ul>

            <h2>{t('refund.eligible.heading')}</h2>
            <p>{t('refund.eligible.intro')}</p>
            <ul>
                <li>{t.rich('refund.eligible.duplicate', { strong })}</li>
                <li>{t.rich('refund.eligible.billingError', { strong })}</li>
                <li>{t.rich('refund.eligible.serviceFailure', { strong })}</li>
                <li>{t.rich('refund.eligible.requiredByLaw', { strong })}</li>
            </ul>
            <p>{t.rich('refund.eligible.exclusions', { terms: termsLink })}</p>

            <h2>{t('refund.request.heading')}</h2>
            <p>{t.rich('refund.request.body', { email: CONTACT_EMAIL, days: REQUEST_WINDOW_DAYS, mail: mailLink })}</p>

            <h2>{t('refund.processing.heading')}</h2>
            <p>{t('refund.processing.body')}</p>

            <h2>{t('refund.changes.heading')}</h2>
            <p>{t('refund.changes.body')}</p>

            <h2>{t('refund.contact.heading')}</h2>
            <p>{t.rich('refund.contact.body', { email: CONTACT_EMAIL, jurisdiction: JURISDICTION, mail: mailLink })}</p>
        </LegalPage>
    );
}

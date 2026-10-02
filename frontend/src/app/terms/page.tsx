import type { Metadata } from 'next';
import type { ReactNode } from 'react';
import LegalPage from '@/components/LegalPage';
import { getFormatters, getT } from '@/lib/i18n/server';

// ⚠️ Fill these in before relying on this page publicly. Replace the bracketed
// placeholders with your real legal entity, jurisdiction, and contact address.
const COMPANY = 'Relay';
const CONTACT_EMAIL = 'bimamaulana063@gmail.com';
const JURISDICTION = 'Indonesia';
// Local midnight, so the date never shows as the day before west of UTC.
const LAST_UPDATED = new Date(2026, 6, 23);

export async function generateMetadata(): Promise<Metadata> {
    const t = await getT('legal');
    return {
        title: t('terms.meta.title'),
        description: t('terms.meta.description'),
    };
}

export default async function TermsOfService() {
    const t = await getT('legal');
    const { formatDate } = await getFormatters();

    return (
        <LegalPage title={t('terms.title')} lastUpdated={formatDate(LAST_UPDATED)}>
            <p>{t('terms.intro', { company: COMPANY })}</p>

            <h2>{t('terms.service.heading')}</h2>
            <p>{t('terms.service.body')}</p>

            <h2>{t('terms.accounts.heading')}</h2>
            <p>{t('terms.accounts.body')}</p>

            <h2>{t('terms.whatsapp.heading')}</h2>
            <p>{t.rich('terms.whatsapp.body', { strong: (chunks: ReactNode) => <strong>{chunks}</strong> })}</p>

            <h2>{t('terms.ai.heading')}</h2>
            <p>{t('terms.ai.body')}</p>

            <h2>{t('terms.acceptableUse.heading')}</h2>
            <ul>
                <li>{t('terms.acceptableUse.spam')}</li>
                <li>{t('terms.acceptableUse.harassment')}</li>
                <li>{t('terms.acceptableUse.disruption')}</li>
                <li>{t('terms.acceptableUse.compliance')}</li>
            </ul>

            <h2>{t('terms.payment.heading')}</h2>
            <p>{t('terms.payment.body')}</p>

            <h2>{t('terms.termination.heading')}</h2>
            <p>{t.rich('terms.termination.body', { privacy: chunks => <a href="/privacy">{chunks}</a> })}</p>

            <h2>{t('terms.disclaimers.heading')}</h2>
            <p>{t('terms.disclaimers.body')}</p>

            <h2>{t('terms.liability.heading')}</h2>
            <p>{t('terms.liability.body')}</p>

            <h2>{t('terms.changes.heading')}</h2>
            <p>{t('terms.changes.body')}</p>

            <h2>{t('terms.law.heading')}</h2>
            <p>
                {t.rich('terms.law.body', {
                    jurisdiction: JURISDICTION,
                    email: CONTACT_EMAIL,
                    mail: chunks => <a href={`mailto:${CONTACT_EMAIL}`}>{chunks}</a>,
                })}
            </p>
        </LegalPage>
    );
}

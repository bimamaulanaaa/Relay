import type { Metadata } from 'next';
import type { ReactNode } from 'react';
import LegalPage from '@/components/LegalPage';
import { getFormatters, getT } from '@/lib/i18n/server';

// ⚠️ Fill these in before relying on this page publicly (and for Google OAuth
// verification). Replace the bracketed placeholders with your real legal entity,
// jurisdiction, and a monitored contact address.
const COMPANY = 'Relay';
const CONTACT_EMAIL = 'bimamaulana063@gmail.com';
const JURISDICTION = 'Indonesia';
// Local midnight, so the date never shows as the day before west of UTC.
const LAST_UPDATED = new Date(2026, 6, 23);

export async function generateMetadata(): Promise<Metadata> {
    const t = await getT('legal');
    return {
        title: t('privacy.meta.title'),
        description: t('privacy.meta.description'),
    };
}

const strong = (chunks: ReactNode) => <strong>{chunks}</strong>;
const mailLink = (chunks: ReactNode) => <a href={`mailto:${CONTACT_EMAIL}`}>{chunks}</a>;

export default async function PrivacyPolicy() {
    const t = await getT('legal');
    const { formatDate } = await getFormatters();

    return (
        <LegalPage title={t('privacy.title')} lastUpdated={formatDate(LAST_UPDATED)}>
            <p>{t('privacy.intro', { company: COMPANY })}</p>

            <h2>{t('privacy.collect.heading')}</h2>
            <ul>
                <li>{t.rich('privacy.collect.account', { strong })}</li>
                <li>{t.rich('privacy.collect.workspace', { strong })}</li>
                <li>{t.rich('privacy.collect.whatsapp', { strong })}</li>
                <li>{t.rich('privacy.collect.knowledge', { strong })}</li>
                <li>{t.rich('privacy.collect.google', { strong })}</li>
                <li>{t.rich('privacy.collect.usage', { strong })}</li>
            </ul>

            <h2>{t('privacy.use.heading')}</h2>
            <ul>
                <li>{t('privacy.use.provide')}</li>
                <li>{t('privacy.use.authenticate')}</li>
                <li>{t('privacy.use.subscriptions')}</li>
                <li>{t('privacy.use.communicate')}</li>
                <li>{t('privacy.use.abuse')}</li>
            </ul>

            <h2>{t('privacy.googleData.heading')}</h2>
            <p>
                {t.rich('privacy.googleData.body', {
                    policy: chunks => (
                        <a href="https://developers.google.com/terms/api-services-user-data-policy" target="_blank" rel="noopener noreferrer">{chunks}</a>
                    ),
                    permissions: chunks => (
                        <a href="https://myaccount.google.com/permissions" target="_blank" rel="noopener noreferrer">{chunks}</a>
                    ),
                })}
            </p>

            <h2>{t('privacy.sharing.heading')}</h2>
            <p>{t('privacy.sharing.intro')}</p>
            <ul>
                <li>{t.rich('privacy.sharing.firebase', { strong })}</li>
                <li>{t.rich('privacy.sharing.openai', { strong })}</li>
                <li>{t.rich('privacy.sharing.llamacloud', { strong })}</li>
                <li>{t.rich('privacy.sharing.ipaymu', { strong })}</li>
                <li>{t.rich('privacy.sharing.aws', { strong })}</li>
            </ul>
            <p>{t('privacy.sharing.whatsapp')}</p>

            <h2>{t('privacy.retention.heading')}</h2>
            <p>{t('privacy.retention.body')}</p>

            <h2>{t('privacy.security.heading')}</h2>
            <p>{t('privacy.security.body')}</p>

            <h2>{t('privacy.rights.heading')}</h2>
            <p>{t('privacy.rights.body')}</p>

            <h2>{t('privacy.changes.heading')}</h2>
            <p>{t('privacy.changes.body')}</p>

            <h2>{t('privacy.contact.heading')}</h2>
            <p>{t.rich('privacy.contact.body', { email: CONTACT_EMAIL, jurisdiction: JURISDICTION, mail: mailLink })}</p>
        </LegalPage>
    );
}

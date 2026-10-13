import type { Metadata } from 'next';
import type { ReactNode } from 'react';
import LegalPage, { LegalList, LegalSection, TextLink } from '@/components/LegalPage';
import { getFormatters, getT } from '@/lib/i18n/server';

// TODO(owner): the legal entity, jurisdiction and a monitored domain contact
// address are pending the owner's decision (DESIGN.md §8.6). Fill them in
// before relying on this page publicly (and for Google OAuth verification).
const COMPANY = 'Relay';
// While the operator's name is still just the product name, the intro names
// Relay once (introWithoutOperator) instead of reading "Relay (“Relay,” …)".
// Putting the real operator in COMPANY switches back to the full intro.
const PRODUCT = 'Relay';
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
const mailLink = (chunks: ReactNode) => <TextLink href={`mailto:${CONTACT_EMAIL}`}>{chunks}</TextLink>;

export default async function PrivacyPolicy() {
    const t = await getT('legal');
    const { formatDate } = await getFormatters();

    return (
        <LegalPage title={t('privacy.title')} lastUpdated={formatDate(LAST_UPDATED)} current="privacy">
            <p>{t(COMPANY === PRODUCT ? 'privacy.introWithoutOperator' : 'privacy.intro', { company: COMPANY })}</p>

            <LegalSection title={t('privacy.collect.heading')}>
                <LegalList>
                    <li>{t.rich('privacy.collect.account', { strong })}</li>
                    <li>{t.rich('privacy.collect.workspace', { strong })}</li>
                    <li>{t.rich('privacy.collect.whatsapp', { strong })}</li>
                    <li>{t.rich('privacy.collect.knowledge', { strong })}</li>
                    <li>{t.rich('privacy.collect.google', { strong })}</li>
                    <li>{t.rich('privacy.collect.usage', { strong })}</li>
                </LegalList>
            </LegalSection>

            <LegalSection title={t('privacy.use.heading')}>
                <LegalList>
                    <li>{t('privacy.use.provide')}</li>
                    <li>{t('privacy.use.authenticate')}</li>
                    <li>{t('privacy.use.subscriptions')}</li>
                    <li>{t('privacy.use.communicate')}</li>
                    <li>{t('privacy.use.abuse')}</li>
                </LegalList>
            </LegalSection>

            <LegalSection title={t('privacy.googleData.heading')}>
                <p>
                    {t.rich('privacy.googleData.body', {
                        policy: chunks => (
                            <TextLink href="https://developers.google.com/terms/api-services-user-data-policy" target="_blank" rel="noopener noreferrer">{chunks}</TextLink>
                        ),
                        permissions: chunks => (
                            <TextLink href="https://myaccount.google.com/permissions" target="_blank" rel="noopener noreferrer">{chunks}</TextLink>
                        ),
                    })}
                </p>
            </LegalSection>

            <LegalSection title={t('privacy.sharing.heading')}>
                <p>{t('privacy.sharing.intro')}</p>
                <LegalList>
                    <li>{t.rich('privacy.sharing.firebase', { strong })}</li>
                    <li>{t.rich('privacy.sharing.openai', { strong })}</li>
                    <li>{t.rich('privacy.sharing.llamacloud', { strong })}</li>
                    <li>{t.rich('privacy.sharing.ipaymu', { strong })}</li>
                    <li>{t.rich('privacy.sharing.aws', { strong })}</li>
                </LegalList>
                <p>{t('privacy.sharing.whatsapp')}</p>
            </LegalSection>

            <LegalSection title={t('privacy.retention.heading')}>
                <p>{t('privacy.retention.body')}</p>
            </LegalSection>

            <LegalSection title={t('privacy.security.heading')}>
                <p>{t('privacy.security.body')}</p>
            </LegalSection>

            <LegalSection title={t('privacy.rights.heading')}>
                <p>{t('privacy.rights.body')}</p>
            </LegalSection>

            <LegalSection title={t('privacy.changes.heading')}>
                <p>{t('privacy.changes.body')}</p>
            </LegalSection>

            <LegalSection title={t('privacy.contact.heading')}>
                <p>{t.rich('privacy.contact.body', { email: CONTACT_EMAIL, jurisdiction: JURISDICTION, mail: mailLink })}</p>
            </LegalSection>
        </LegalPage>
    );
}

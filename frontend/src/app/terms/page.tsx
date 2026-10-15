import type { Metadata } from 'next';
import type { ReactNode } from 'react';
import LegalPage, { LegalList, LegalSection, TextLink } from '@/components/LegalPage';
import { getFormatters, getT } from '@/lib/i18n/server';

// TODO(owner): the legal entity, jurisdiction and a monitored domain contact
// address are pending the owner's decision (DESIGN.md §8.6). Fill them in
// before relying on this page publicly.
const COMPANY = 'Relay';
// While the operator's name is still just the product name, the intro names
// Relay once (introWithoutOperator) instead of reading "Relay (“Relay,” …)".
// Putting the real operator in COMPANY switches back to the full intro.
const PRODUCT = 'Relay';
const CONTACT_EMAIL = 'bimamaulana063@gmail.com';
const JURISDICTION = 'Indonesia';
// Local midnight, so the date never shows as the day before west of UTC.
const LAST_UPDATED = new Date(2026, 9, 15);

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
        <LegalPage title={t('terms.title')} lastUpdated={formatDate(LAST_UPDATED)} current="terms">
            <p>{t(COMPANY === PRODUCT ? 'terms.introWithoutOperator' : 'terms.intro', { company: COMPANY })}</p>

            <LegalSection title={t('terms.service.heading')}>
                <p>{t('terms.service.body')}</p>
            </LegalSection>

            <LegalSection title={t('terms.accounts.heading')}>
                <p>{t('terms.accounts.body')}</p>
            </LegalSection>

            <LegalSection title={t('terms.whatsapp.heading')}>
                <p>{t.rich('terms.whatsapp.body', { strong: (chunks: ReactNode) => <strong>{chunks}</strong> })}</p>
            </LegalSection>

            <LegalSection title={t('terms.ai.heading')}>
                <p>{t('terms.ai.body')}</p>
            </LegalSection>

            <LegalSection title={t('terms.acceptableUse.heading')}>
                <LegalList>
                    <li>{t('terms.acceptableUse.spam')}</li>
                    <li>{t('terms.acceptableUse.harassment')}</li>
                    <li>{t('terms.acceptableUse.disruption')}</li>
                    <li>{t('terms.acceptableUse.compliance')}</li>
                </LegalList>
            </LegalSection>

            <LegalSection title={t('terms.payment.heading')}>
                <p>{t('terms.payment.body')}</p>
            </LegalSection>

            <LegalSection title={t('terms.termination.heading')}>
                <p>{t.rich('terms.termination.body', { privacy: chunks => <TextLink href="/privacy">{chunks}</TextLink> })}</p>
            </LegalSection>

            <LegalSection title={t('terms.disclaimers.heading')}>
                <p>{t('terms.disclaimers.body')}</p>
            </LegalSection>

            <LegalSection title={t('terms.liability.heading')}>
                <p>{t('terms.liability.body')}</p>
            </LegalSection>

            <LegalSection title={t('terms.changes.heading')}>
                <p>{t('terms.changes.body')}</p>
            </LegalSection>

            <LegalSection title={t('terms.law.heading')}>
                <p>
                    {t.rich('terms.law.body', {
                        jurisdiction: JURISDICTION,
                        email: CONTACT_EMAIL,
                        mail: chunks => <TextLink href={`mailto:${CONTACT_EMAIL}`}>{chunks}</TextLink>,
                    })}
                </p>
            </LegalSection>
        </LegalPage>
    );
}

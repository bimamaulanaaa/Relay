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
const termsLink = (chunks: ReactNode) => <TextLink href="/terms">{chunks}</TextLink>;
const mailLink = (chunks: ReactNode) => <TextLink href={`mailto:${CONTACT_EMAIL}`}>{chunks}</TextLink>;

export default async function RefundPolicy() {
    const t = await getT('legal');
    const { formatDate } = await getFormatters();

    return (
        <LegalPage title={t('refund.title')} lastUpdated={formatDate(LAST_UPDATED)} current="refund">
            <p>{t.rich(COMPANY === PRODUCT ? 'refund.introWithoutOperator' : 'refund.intro', { company: COMPANY, terms: termsLink })}</p>

            <LegalSection title={t('refund.billing.heading')}>
                <p>{t('refund.billing.body')}</p>
            </LegalSection>

            <LegalSection title={t('refund.general.heading')}>
                <LegalList>
                    <li>{t.rich('refund.general.nonRefundable', { strong })}</li>
                    <li>{t('refund.general.cancel')}</li>
                    <li>{t('refund.general.free')}</li>
                </LegalList>
            </LegalSection>

            <LegalSection title={t('refund.eligible.heading')}>
                <p>{t('refund.eligible.intro')}</p>
                <LegalList>
                    <li>{t.rich('refund.eligible.duplicate', { strong })}</li>
                    <li>{t.rich('refund.eligible.billingError', { strong })}</li>
                    <li>{t.rich('refund.eligible.serviceFailure', { strong })}</li>
                    <li>{t.rich('refund.eligible.requiredByLaw', { strong })}</li>
                </LegalList>
                <p>{t.rich('refund.eligible.exclusions', { terms: termsLink })}</p>
            </LegalSection>

            <LegalSection title={t('refund.request.heading')}>
                <p>{t.rich('refund.request.body', { email: CONTACT_EMAIL, days: REQUEST_WINDOW_DAYS, mail: mailLink })}</p>
            </LegalSection>

            <LegalSection title={t('refund.processing.heading')}>
                <p>{t('refund.processing.body')}</p>
            </LegalSection>

            <LegalSection title={t('refund.changes.heading')}>
                <p>{t('refund.changes.body')}</p>
            </LegalSection>

            <LegalSection title={t('refund.contact.heading')}>
                <p>{t.rich('refund.contact.body', { email: CONTACT_EMAIL, jurisdiction: JURISDICTION, mail: mailLink })}</p>
            </LegalSection>
        </LegalPage>
    );
}

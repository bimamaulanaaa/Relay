import type { Metadata } from 'next';
import { Fragment, type ReactNode } from 'react';
import LegalPage from '@/components/LegalPage';
import { getFormatters, getT } from '@/lib/i18n/server';

const CONTACT_EMAIL = 'bimamaulana063@gmail.com';
// Local midnight, so the date never shows as the day before west of UTC.
const LAST_UPDATED = new Date(2026, 6, 24);

// Display order of the questions; the text lives under legal.faq.items.<id>.
const QUESTIONS = [
    'whatIsRelay',
    'officialApi',
    'aiKnowledge',
    'humanTakeover',
    'dataSafety',
    'pricing',
    'cancel',
    'connectWhatsapp',
    'languages',
    'help',
] as const;

export async function generateMetadata(): Promise<Metadata> {
    const t = await getT('legal');
    return {
        title: t('faq.meta.title'),
        description: t('faq.meta.description'),
    };
}

// Every answer gets the same tag set; a message ignores the tags it doesn't use.
const richValues = {
    email: CONTACT_EMAIL,
    mail: (chunks: ReactNode) => <a href={`mailto:${CONTACT_EMAIL}`}>{chunks}</a>,
    terms: (chunks: ReactNode) => <a href="/terms">{chunks}</a>,
    privacy: (chunks: ReactNode) => <a href="/privacy">{chunks}</a>,
    refund: (chunks: ReactNode) => <a href="/refund">{chunks}</a>,
};

export default async function FAQ() {
    const t = await getT('legal');
    const { formatDate } = await getFormatters();

    return (
        <LegalPage title={t('faq.title')} lastUpdated={formatDate(LAST_UPDATED)}>
            <p>{t.rich('faq.intro', richValues)}</p>

            {QUESTIONS.map(id => (
                <Fragment key={id}>
                    <h2>{t(`faq.items.${id}.question`)}</h2>
                    <p>{t.rich(`faq.items.${id}.answer`, richValues)}</p>
                </Fragment>
            ))}
        </LegalPage>
    );
}

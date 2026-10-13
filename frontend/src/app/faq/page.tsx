import type { Metadata } from 'next';
import type { ReactNode } from 'react';
import LegalPage, { TextLink } from '@/components/LegalPage';
import { getT } from '@/lib/i18n/server';

// TODO(owner): a monitored domain contact address is pending the owner's
// decision (DESIGN.md §8.6).
const CONTACT_EMAIL = 'bimamaulana063@gmail.com';

// Display order of the questions; the text lives under legal.faq.items.<id>.
const QUESTIONS = [
    'whatIsRelay',
    'officialApi',
    'aiKnowledge',
    'humanTakeover',
    'dataSafety',
    'pricing',
    'renewal',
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
    mail: (chunks: ReactNode) => <TextLink href={`mailto:${CONTACT_EMAIL}`}>{chunks}</TextLink>,
    terms: (chunks: ReactNode) => <TextLink href="/terms">{chunks}</TextLink>,
    privacy: (chunks: ReactNode) => <TextLink href="/privacy">{chunks}</TextLink>,
    refund: (chunks: ReactNode) => <TextLink href="/refund">{chunks}</TextLink>,
    pricing: (chunks: ReactNode) => <TextLink href="/#pricing">{chunks}</TextLink>,
};

// Not a versioned legal document, so no "Last updated" line: a question list
// separated by hairlines, each question an h2 with its answer under it.
export default async function FAQ() {
    const t = await getT('legal');

    return (
        <LegalPage title={t('faq.title')} current="faq">
            <p>{t.rich('faq.intro', richValues)}</p>

            <div className="divide-y">
                {QUESTIONS.map(id => (
                    <section key={id} className="py-6 first:pt-0 last:pb-0">
                        <h2 className="text-lg font-semibold text-ink">{t(`faq.items.${id}.question`)}</h2>
                        <p className="mt-2">{t.rich(`faq.items.${id}.answer`, richValues)}</p>
                    </section>
                ))}
            </div>
        </LegalPage>
    );
}

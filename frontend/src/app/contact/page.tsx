import type { Metadata } from 'next';
import LegalPage, { TextLink } from '@/components/LegalPage';
import { Card, buttonClasses } from '@/components/ui';
import { getT } from '@/lib/i18n/server';

// TODO(owner): a monitored domain email is pending the owner's decision
// (DESIGN.md §8.6). Phone, WhatsApp and address are the real ones.
const EMAIL = 'bimamaulana063@gmail.com';
const PHONE_DISPLAY = '+62 851-3563-7931';
const PHONE_E164 = '+6285135637931';
const WHATSAPP = '6285135637931';
const ADDRESS = 'Jl. Suka Makmur No. 30 LK V, Medan, Sumatera Utara 20146';

export async function generateMetadata(): Promise<Metadata> {
    const t = await getT('legal');
    return {
        title: t('contact.meta.title'),
        description: t('contact.meta.description'),
    };
}

// Not a versioned legal document, so no "Last updated" line. The channels are
// a description list in one card: label on the left (on top on phones),
// value on the right.
const ROW = 'grid gap-1 px-5 py-4 sm:grid-cols-[9rem_minmax(0,1fr)] sm:items-baseline sm:gap-4';
const LABEL = 'text-sm text-ink-soft';
const VALUE = 'min-w-0 text-ink';

export default async function Contact() {
    const t = await getT('legal');

    return (
        <LegalPage title={t('contact.title')} current="contact">
            <p>{t('contact.intro')}</p>

            <Card>
                <dl className="divide-y">
                    <div className={ROW}>
                        <dt className={LABEL}>{t('contact.email.heading')}</dt>
                        <dd className={VALUE}>
                            <TextLink href={`mailto:${EMAIL}`} className="break-all">{EMAIL}</TextLink>
                        </dd>
                    </div>
                    <div className={ROW}>
                        <dt className={LABEL}>{t('contact.phone.heading')}</dt>
                        <dd className={`${VALUE} flex flex-wrap items-center gap-x-4 gap-y-3`}>
                            <TextLink href={`tel:${PHONE_E164}`} className="tabular-nums">{PHONE_DISPLAY}</TextLink>
                            <a
                                href={`https://wa.me/${WHATSAPP}`}
                                target="_blank"
                                rel="noopener noreferrer"
                                className={buttonClasses({ size: 'sm' })}
                            >
                                {t('contact.phone.chat')}
                            </a>
                        </dd>
                    </div>
                    <div className={ROW}>
                        <dt className={LABEL}>{t('contact.address.heading')}</dt>
                        <dd className={VALUE}>
                            <address className="not-italic">{ADDRESS}</address>
                        </dd>
                    </div>
                </dl>
            </Card>
        </LegalPage>
    );
}

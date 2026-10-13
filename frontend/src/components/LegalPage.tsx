import Link from 'next/link';
import type { ComponentPropsWithoutRef, ReactNode } from 'react';
import ThemeToggle from '@/components/ThemeToggle';
import LanguageSwitcher from '@/components/LanguageSwitcher';
import { Logo } from '@/components/Logo';
import { focusRing, linkClasses } from '@/components/ui';
import { getT } from '@/lib/i18n/server';
import { cn } from '@/lib/utils';

// Shared chrome for the public info pages (/privacy, /terms, /refund, /faq,
// /contact): the standalone-page header and footer from DESIGN.md §6 around a
// single reading column. Pages compose their body from the pieces exported
// below (LegalSection, LegalList, TextLink), so every page gets the same
// type scale: h1 28/36, section h2 18/26, body 16/24 in a ~70 character
// measure. `title` and `lastUpdated` arrive already translated/formatted.

type InfoPage = 'privacy' | 'terms' | 'refund' | 'faq' | 'contact';

// One reading column for the header, title and body, so the logo lines up
// with the text. 39rem minus the page padding leaves 576px of 16px text:
// about 70 characters a line (measured in the browser, Indonesian and English).
const COLUMN = 'mx-auto w-full max-w-[39rem] px-4 sm:px-6';

// Footer entries look like the homepage footer's (quiet ink-soft text, ink on
// hover) and are 44px tall on phones so each one is a full touch target.
const FOOTER_ITEM = 'inline-flex min-h-11 items-center rounded-badge sm:min-h-0';

const FOOTER_LINKS = [
    { page: 'privacy', href: '/privacy' },
    { page: 'terms', href: '/terms' },
    { page: 'refund', href: '/refund' },
    { page: 'faq', href: '/faq' },
    { page: 'contact', href: '/contact' },
    { page: 'home', href: '/' },
] as const;

export default async function LegalPage({
    title,
    lastUpdated,
    current,
    children,
}: {
    title: string;
    /** Legal documents only. The FAQ and contact page are not versioned documents, so they leave it out. */
    lastUpdated?: string;
    /** The page being shown: its footer entry is plain text with aria-current instead of a link to itself. */
    current: InfoPage;
    children: ReactNode;
}) {
    const t = await getT('common');
    const tl = await getT('legal');
    return (
        <div className="flex min-h-screen flex-col bg-surface">
            <header className="border-b">
                <div className={cn(COLUMN, 'flex h-14 items-center justify-between gap-4')}>
                    <Link href="/" aria-label="Relay" className="flex rounded-badge focus-ring">
                        <Logo variant="lockup" size={28} decorative />
                    </Link>
                    <div className="flex items-center gap-2">
                        <LanguageSwitcher />
                        <ThemeToggle />
                    </div>
                </div>
            </header>

            <main className="flex-1">
                <article className={cn(COLUMN, 'pb-12 pt-8 sm:pb-16 sm:pt-12')}>
                    <header className="border-b pb-6">
                        <h1 className="text-2xl font-semibold text-ink">{title}</h1>
                        {lastUpdated && (
                            <p className="mt-2 text-sm text-ink-soft">{t('legalPage.lastUpdated', { date: lastUpdated })}</p>
                        )}
                    </header>
                    <div className="mt-8 space-y-8 text-base text-ink-muted [&_strong]:font-semibold [&_strong]:text-ink">
                        {children}
                    </div>
                </article>
            </main>

            <footer className="border-t">
                <nav aria-label={tl('footer.label')} className="mx-auto w-full max-w-3xl px-4 py-3 sm:px-6 sm:py-6">
                    <ul className="flex flex-wrap justify-center gap-x-4 text-sm sm:gap-y-2">
                        {FOOTER_LINKS.map(({ page, href }) => (
                            <li key={page}>
                                {page === current ? (
                                    <span aria-current="page" className={cn(FOOTER_ITEM, 'font-medium text-ink')}>
                                        {t(`links.${page}`)}
                                    </span>
                                ) : (
                                    <Link href={href} className={cn(FOOTER_ITEM, 'text-ink-soft transition-colors hover:text-ink', focusRing)}>
                                        {t(`links.${page}`)}
                                    </Link>
                                )}
                            </li>
                        ))}
                    </ul>
                </nav>
            </footer>
        </div>
    );
}

/** One section of a page: an h2 and its paragraphs or lists. */
export function LegalSection({ title, children }: { title: ReactNode; children: ReactNode }) {
    return (
        <section>
            <h2 className="text-lg font-semibold text-ink">{title}</h2>
            <div className="mt-3 space-y-4">{children}</div>
        </section>
    );
}

/** Bulleted list inside a section. */
export function LegalList({ children }: { children: ReactNode }) {
    return <ul className="list-disc space-y-2 pl-5 marker:text-ink-soft">{children}</ul>;
}

/** A link inside running text: underlined brand text with the focus outline (linkClasses). */
export function TextLink({ className, ...rest }: ComponentPropsWithoutRef<'a'>) {
    return <a className={cn(linkClasses, className)} {...rest} />;
}

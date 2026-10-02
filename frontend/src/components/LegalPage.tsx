import Link from 'next/link';
import ThemeToggle from '@/components/ThemeToggle';
import LanguageSwitcher from '@/components/LanguageSwitcher';
import { getT } from '@/lib/i18n/server';

// Shared chrome for the static legal pages (/privacy, /terms). Keeps the two
// pages visually identical and matched to the rest of the app's surface/ink/
// brand tokens. Content is passed as children and styled via the descendant
// selectors below so each page can author plain <h2>/<p>/<ul> markup.
// `title` and `lastUpdated` arrive already translated/formatted by the page.
export default async function LegalPage({
    title,
    lastUpdated,
    children,
}: {
    title: string;
    lastUpdated: string;
    children: React.ReactNode;
}) {
    const t = await getT('common');
    return (
        <div className="min-h-screen bg-surface-muted">
            <header className="border-b border-surface-border bg-surface">
                <div className="max-w-3xl mx-auto px-6 py-4 flex items-center justify-between">
                    <Link href="/" className="flex items-center gap-2.5 group">
                        <span className="w-8 h-8 rounded-lg overflow-hidden bg-surface-muted flex items-center justify-center">
                            {/* eslint-disable-next-line @next/next/no-img-element */}
                            <img src="/logo.png" alt="Relay" className="w-full h-full object-cover scale-150" />
                        </span>
                        <span className="font-bold text-ink tracking-tight group-hover:text-brand-600 transition-colors">Relay</span>
                    </Link>
                    <div className="flex items-center gap-2">
                        <LanguageSwitcher />
                        <ThemeToggle />
                    </div>
                </div>
            </header>

            <main className="max-w-3xl mx-auto px-6 py-10">
                <div className="bg-surface border border-surface-border rounded-2xl shadow-soft p-8 sm:p-10">
                    <h1 className="text-3xl font-bold text-ink tracking-tight mb-1">{title}</h1>
                    <p className="text-sm text-ink-faint mb-8">{t('legalPage.lastUpdated', { date: lastUpdated })}</p>

                    <div
                        className="text-ink-muted leading-relaxed
                            [&_h2]:text-xl [&_h2]:font-semibold [&_h2]:text-ink [&_h2]:mt-8 [&_h2]:mb-2
                            [&_p]:mb-3
                            [&_ul]:list-disc [&_ul]:pl-6 [&_ul]:space-y-1 [&_ul]:mb-3
                            [&_a]:text-brand-600 [&_a]:underline [&_a:hover]:text-brand-700
                            [&_strong]:text-ink [&_strong]:font-semibold"
                    >
                        {children}
                    </div>
                </div>

                <div className="mt-6 flex flex-wrap items-center justify-center gap-x-4 gap-y-1 text-sm text-ink-faint">
                    <Link href="/privacy" className="hover:text-brand-600 transition-colors">{t('links.privacy')}</Link>
                    <span aria-hidden>·</span>
                    <Link href="/terms" className="hover:text-brand-600 transition-colors">{t('links.terms')}</Link>
                    <span aria-hidden>·</span>
                    <Link href="/refund" className="hover:text-brand-600 transition-colors">{t('links.refund')}</Link>
                    <span aria-hidden>·</span>
                    <Link href="/faq" className="hover:text-brand-600 transition-colors">{t('links.faq')}</Link>
                    <span aria-hidden>·</span>
                    <Link href="/contact" className="hover:text-brand-600 transition-colors">{t('links.contact')}</Link>
                    <span aria-hidden>·</span>
                    <Link href="/" className="hover:text-brand-600 transition-colors">{t('links.home')}</Link>
                </div>
            </main>
        </div>
    );
}

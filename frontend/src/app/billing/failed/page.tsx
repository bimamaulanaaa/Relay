'use client';

// User cancelled or the payment failed at iPaymu. No subscription state
// changed on our side (webhook wouldn't have fired). Just guide them back.

import type { ReactNode } from 'react';
import Link from 'next/link';
import { useT } from '@/lib/i18n/client';
import { Logo } from '@/components/Logo';
import LanguageSwitcher from '@/components/LanguageSwitcher';
import ThemeToggle from '@/components/ThemeToggle';
import { Card, CardBody, CardFooter, buttonClasses } from '@/components/ui';

export default function BillingFailed() {
    const t = useT('billing');
    return (
        <BillingResultShell>
            <Card className="w-full max-w-sm">
                {/* CardHeader only renders h2/h3; this page's one h1 uses the same layout. */}
                <div className="px-5 pt-5">
                    <h1 className="text-lg font-semibold text-ink">{t('failed.title')}</h1>
                </div>
                <CardBody>
                    <p className="text-sm text-ink-muted">{t('failed.body')}</p>
                </CardBody>
                <CardFooter>
                    <Link href="/inbox" className={buttonClasses({ variant: 'secondary' })}>
                        {t('failed.backToInbox')}
                    </Link>
                    <Link href="/billing" className={buttonClasses({ variant: 'primary' })}>
                        {t('failed.tryAgain')}
                    </Link>
                </CardFooter>
            </Card>
        </BillingResultShell>
    );
}

// The standalone-page frame (DESIGN.md §6), shared in shape with the success page.
function BillingResultShell({ children }: { children: ReactNode }) {
    const t = useT('billing');
    const tc = useT('common');
    const linkClass = 'rounded-badge py-1 text-ink-soft underline-offset-2 transition-colors hover:text-ink hover:underline focus-ring';
    return (
        <div className="flex min-h-screen flex-col bg-surface-muted">
            <header className="flex h-14 items-center justify-between gap-3 px-4 sm:px-6">
                <Link href="/" aria-label={t('result.homeLink')} className="flex h-11 items-center rounded-badge focus-ring">
                    <Logo variant="lockup" size={28} decorative />
                </Link>
                <div className="flex items-center gap-2">
                    <LanguageSwitcher />
                    <ThemeToggle />
                </div>
            </header>
            <main className="flex flex-1 items-start justify-center px-4 py-8 sm:items-center">{children}</main>
            <footer className="flex flex-wrap justify-center gap-x-4 gap-y-1 px-4 py-5 text-sm">
                <Link href="/privacy" className={linkClass}>{tc('links.privacy')}</Link>
                <Link href="/terms" className={linkClass}>{tc('links.terms')}</Link>
                <Link href="/refund" className={linkClass}>{tc('links.refund')}</Link>
                <Link href="/contact" className={linkClass}>{tc('links.contact')}</Link>
            </footer>
        </div>
    );
}

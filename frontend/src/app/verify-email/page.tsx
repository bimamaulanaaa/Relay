'use client';

import { Suspense } from 'react';
import Link from 'next/link';
import { useSearchParams } from 'next/navigation';
import { withNext } from '@/lib/nextPath';
import ThemeToggle from '@/components/ThemeToggle';
import LanguageSwitcher from '@/components/LanguageSwitcher';
import { Logo } from '@/components/Logo';
import { Card, CardBody, CardFooter, Notice, Spinner, buttonClasses } from '@/components/ui';
import { useT } from '@/lib/i18n/client';

function VerifyEmailBody() {
    const params = useSearchParams();
    const t = useT('auth');
    const sentTo = params.get('email');
    const email = sentTo || t('verify.yourEmail');
    const reason = params.get('reason');

    return (
        <Card className="w-full max-w-sm">
            {/* CardHeader only renders h2/h3; this page's one h1 uses the same layout. */}
            <div className="px-5 pt-5">
                <h1 className="text-lg font-semibold text-ink">
                    {reason === 'required' ? t('verify.requiredTitle') : t('verify.sentTitle')}
                </h1>
                <p className="mt-2 text-sm text-ink-muted">
                    {reason === 'required'
                        ? t('verify.requiredBody')
                        : t.rich('verify.sentBody', {
                            email,
                            // Only a real address is emphasised; the "your email" fallback reads as plain text.
                            b: chunks => (sentTo ? <span className="break-words font-semibold text-ink">{chunks}</span> : <>{chunks}</>),
                        })}
                </p>
            </div>
            <CardBody>
                <Notice tone="neutral">
                    <p>{t('verify.spamHint')}</p>
                    <p className="mt-1">{t('verify.resendHint', { action: t('login.resendVerification') })}</p>
                </Notice>
            </CardBody>
            <CardFooter>
                <Link
                    href={withNext('/login', params.get('next'))}
                    className={buttonClasses({ variant: 'primary', fullWidth: true })}
                >
                    {t('verify.goToSignIn')}
                </Link>
            </CardFooter>
        </Card>
    );
}

export default function VerifyEmail() {
    const t = useT('auth');
    const tc = useT('common');
    const footerLink = 'rounded-badge py-1 text-ink-soft underline-offset-2 transition-colors hover:text-ink hover:underline focus-ring';
    return (
        <div className="flex min-h-screen flex-col bg-surface-muted">
            <header className="flex h-14 items-center justify-between gap-3 px-4 sm:px-6">
                <Link href="/" aria-label={t('shared.homeLink')} className="flex h-11 items-center rounded-badge focus-ring">
                    <Logo variant="lockup" size={28} decorative />
                </Link>
                <div className="flex items-center gap-2">
                    <LanguageSwitcher />
                    <ThemeToggle />
                </div>
            </header>

            <main className="flex flex-1 items-start justify-center px-4 py-8 sm:items-center">
                {/* useSearchParams needs a Suspense boundary in the app router. */}
                <Suspense fallback={<Spinner label={tc('status.loading')} />}>
                    <VerifyEmailBody />
                </Suspense>
            </main>

            {/* Same footer as login and register: only links to pages that exist. */}
            <footer className="flex flex-wrap justify-center gap-x-4 gap-y-1 px-4 py-5 text-sm">
                <Link href="/privacy" className={footerLink}>{tc('links.privacy')}</Link>
                <Link href="/terms" className={footerLink}>{tc('links.terms')}</Link>
                <Link href="/contact" className={footerLink}>{tc('links.contact')}</Link>
            </footer>
        </div>
    );
}

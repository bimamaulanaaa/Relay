'use client';

// Landing page after iPaymu redirects the user back post-payment. The actual
// subscription activation happens on the backend via the webhook — this page
// just confirms and points them into the app. If the webhook was slow the
// user might see "still processing" for a moment; we poll /billing/subscription
// so the UI catches up when activation lands.

import { useEffect, useState, type ReactNode } from 'react';
import Link from 'next/link';
import api from '@/lib/api';
import { useI18n, useT } from '@/lib/i18n/client';
import { Logo } from '@/components/Logo';
import LanguageSwitcher from '@/components/LanguageSwitcher';
import ThemeToggle from '@/components/ThemeToggle';
import { Button, Card, CardBody, CardFooter, Notice, Spinner, buttonClasses } from '@/components/ui';

// How long "confirming" may look normal before we say it is taking longer.
const SLOW_AFTER_MS = 30_000;

export default function BillingSuccess() {
    const t = useT('billing');
    const { formatDate } = useI18n();
    const [plan, setPlan] = useState<string | null>(null);
    const [periodEnd, setPeriodEnd] = useState<string | null>(null);
    const [slow, setSlow] = useState(false);

    // Poll subscription status for up to ~30s waiting for the iPaymu webhook.
    // The attempt count lives in this closure, not in state: when it was state
    // and an effect dependency, every attempt re-ran the effect, which fired the
    // next request immediately — an unthrottled loop that never stopped.
    useEffect(() => {
        let stop = false;
        let timer: ReturnType<typeof setTimeout> | undefined;
        let attempts = 0;
        const check = async () => {
            if (stop) return;
            try {
                const res = await api.get<{ plan: { id: string; name: string }; current_period_end?: string }>('/billing/subscription');
                if (stop) return;
                if (res.data.plan.id !== 'starter') {
                    setPlan(res.data.plan.name);
                    setPeriodEnd(res.data.current_period_end ?? null);
                    return;
                }
            } catch { /* ignore */ }
            attempts += 1;
            if (!stop && attempts < 15) timer = setTimeout(check, 2000);
        };
        check();
        return () => { stop = true; if (timer) clearTimeout(timer); };
    }, []);

    // Display only: after ~30s without a confirmation, say so instead of
    // leaving a spinner that looks endless.
    useEffect(() => {
        const id = setTimeout(() => setSlow(true), SLOW_AFTER_MS);
        return () => clearTimeout(id);
    }, []);

    return (
        <BillingResultShell>
            <Card className="w-full max-w-sm">
                {/* CardHeader only renders h2/h3; this page's one h1 uses the same layout. */}
                <div className="px-5 pt-5">
                    <h1 className="text-lg font-semibold text-ink">
                        {plan ? t('success.title') : t('success.confirming')}
                    </h1>
                </div>
                <CardBody className="space-y-4">
                    {plan ? (
                        <>
                            <p className="text-sm text-ink-muted">
                                {t.rich('success.unlocked', { plan, b: chunks => <b className="font-semibold text-ink">{chunks}</b> })}
                            </p>
                            {periodEnd && (
                                <p className="text-sm text-ink-soft tabular-nums">
                                    {t('current.activeUntil', { date: formatDate(periodEnd) })}
                                </p>
                            )}
                        </>
                    ) : (
                        <>
                            <p className="text-sm text-ink-muted">{t('success.waiting')}</p>
                            {slow ? (
                                <Notice
                                    tone="warning"
                                    role="alert"
                                    action={<Button size="sm" onClick={() => window.location.reload()}>{t('success.checkAgain')}</Button>}
                                >
                                    {t('success.slow')}
                                </Notice>
                            ) : (
                                <Spinner label={t('success.checking')} />
                            )}
                        </>
                    )}
                </CardBody>
                <CardFooter>
                    <Link href="/inbox" className={buttonClasses({ variant: plan ? 'primary' : 'secondary', fullWidth: true })}>
                        {t('success.goToInbox')}
                    </Link>
                </CardFooter>
            </Card>
        </BillingResultShell>
    );
}

// The standalone-page frame (DESIGN.md §6), shared in shape with the failed page.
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

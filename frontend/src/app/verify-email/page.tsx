'use client';

import { Suspense } from 'react';
import Link from 'next/link';
import { useSearchParams } from 'next/navigation';
import { withNext } from '@/lib/nextPath';
import { Mail } from 'lucide-react';
import ThemeToggle from '@/components/ThemeToggle';
import LanguageSwitcher from '@/components/LanguageSwitcher';
import { useT } from '@/lib/i18n/client';

function VerifyEmailBody() {
    const params = useSearchParams();
    const t = useT('auth');
    const email = params.get('email') || t('verify.yourEmail');
    const reason = params.get('reason');

    return (
        <div className="max-w-md w-full bg-surface rounded-2xl shadow-soft p-8 border border-surface-border text-center">
            <div className="w-14 h-14 rounded-2xl bg-brand-500/10 text-brand-600 mx-auto mb-5 flex items-center justify-center ring-1 ring-brand-500/20">
                <Mail className="w-7 h-7" />
            </div>
            <h2 className="text-2xl font-semibold text-ink mb-2">
                {reason === 'required' ? t('verify.requiredTitle') : t('verify.sentTitle')}
            </h2>
            <p className="text-ink-soft text-sm leading-relaxed mb-6">
                {reason === 'required'
                    ? t('verify.requiredBody')
                    : t.rich('verify.sentBody', {
                        email,
                        b: chunks => <span className="font-semibold text-ink">{chunks}</span>,
                    })}
            </p>
            <div className="text-xs text-ink-soft space-y-1 mb-6">
                <p>{t('verify.spamHint')}</p>
                <p>{t('verify.resendHint', { action: t('login.resendVerification') })}</p>
            </div>
            <Link
                href={withNext('/login', params.get('next'))}
                className="inline-block py-2.5 px-6 bg-brand-500 hover:bg-brand-600 text-white font-semibold rounded-lg shadow-soft transition-colors"
            >
                {t('verify.goToSignIn')}
            </Link>
        </div>
    );
}

export default function VerifyEmail() {
    const tc = useT('common');
    return (
        <div className="min-h-screen flex items-center justify-center p-4 bg-surface-muted relative">
            <div className="absolute top-4 right-4 flex items-center gap-2">
                <LanguageSwitcher />
                <ThemeToggle />
            </div>
            {/* useSearchParams needs a Suspense boundary in the app router. */}
            <Suspense fallback={<div className="text-ink-soft">{tc('status.loading')}</div>}>
                <VerifyEmailBody />
            </Suspense>
        </div>
    );
}

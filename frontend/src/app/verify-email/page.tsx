'use client';

import { Suspense } from 'react';
import Link from 'next/link';
import { useSearchParams } from 'next/navigation';
import { withNext } from '@/lib/nextPath';
import { Mail } from 'lucide-react';
import ThemeToggle from '@/components/ThemeToggle';

function VerifyEmailBody() {
    const params = useSearchParams();
    const email = params.get('email') || 'your email';
    const reason = params.get('reason');

    return (
        <div className="max-w-md w-full bg-surface rounded-2xl shadow-soft p-8 border border-surface-border text-center">
            <div className="w-14 h-14 rounded-2xl bg-brand-500/10 text-brand-600 mx-auto mb-5 flex items-center justify-center ring-1 ring-brand-500/20">
                <Mail className="w-7 h-7" />
            </div>
            <h2 className="text-2xl font-semibold text-ink mb-2">
                {reason === 'required' ? 'Verify your email' : 'Check your inbox'}
            </h2>
            <p className="text-ink-soft text-sm leading-relaxed mb-6">
                {reason === 'required' ? (
                    <>You need to verify your email before you can use Relay. Open the link we sent you and click the button inside.</>
                ) : (
                    <>We sent a verification link to <span className="font-semibold text-ink">{email}</span>. Click the link inside to activate your Relay account, then come back and sign in.</>
                )}
            </p>
            <div className="text-xs text-ink-soft space-y-1 mb-6">
                <p>Didn&apos;t get it? Check your spam folder.</p>
                <p>Still nothing? Sign in and use the &quot;Resend verification email&quot; link.</p>
            </div>
            <Link
                href={withNext('/login', params.get('next'))}
                className="inline-block py-2.5 px-6 bg-brand-500 hover:bg-brand-600 text-white font-semibold rounded-lg shadow-soft transition-colors"
            >
                Go to Sign In
            </Link>
        </div>
    );
}

export default function VerifyEmail() {
    return (
        <div className="min-h-screen flex items-center justify-center p-4 bg-surface-muted relative">
            <div className="absolute top-4 right-4">
                <ThemeToggle />
            </div>
            {/* useSearchParams needs a Suspense boundary in the app router. */}
            <Suspense fallback={<div className="text-ink-soft">Loading…</div>}>
                <VerifyEmailBody />
            </Suspense>
        </div>
    );
}

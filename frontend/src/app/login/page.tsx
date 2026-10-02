'use client';

import { Suspense, useEffect, useState } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import Link from 'next/link';
import {
    signInWithEmailAndPassword,
    sendEmailVerification,
    signOut,
    sendPasswordResetEmail,
} from 'firebase/auth';
import { auth } from '@/lib/firebase';
import ThemeToggle from '@/components/ThemeToggle';
import GoogleSignInButton from '@/components/GoogleSignInButton';
import LanguageSwitcher from '@/components/LanguageSwitcher';
import { safeNext, withNext } from '@/lib/nextPath';
import { useT } from '@/lib/i18n/client';
import type { TKey } from '@/lib/i18n/types';

// useSearchParams() forces this page out of static generation into
// client-side rendering, and Next.js requires a Suspense boundary around it
// during the build's page-info pass. LoginBody holds all the actual state.
export default function LoginPage() {
    return (
        <Suspense fallback={null}>
            <LoginBody />
        </Suspense>
    );
}

function LoginBody() {
    const router = useRouter();
    const searchParams = useSearchParams();
    const t = useT('auth');
    // Where to land after signing in. Set by e.g. the homepage pricing CTA so a
    // visitor who picked a plan goes straight to checkout instead of the inbox.
    const next = safeNext(searchParams.get('next'));
    const [email, setEmail] = useState('');
    const [password, setPassword] = useState('');
    const [error, setError] = useState('');
    // Info notices are always our own copy, so keep the key and translate at
    // render; the ?verified=1 notice then follows a language switch.
    const [info, setInfo] = useState<TKey<'auth'> | ''>('');
    const [loading, setLoading] = useState(false);
    const [needsVerify, setNeedsVerify] = useState(false);

    // "?verified=1" is set by Firebase's email verification link redirect.
    useEffect(() => {
        if (searchParams.get('verified') === '1') {
            setInfo('login.info.emailVerified');
        }
    }, [searchParams]);

    const handleSubmit = async (e: React.FormEvent) => {
        e.preventDefault();
        setError('');
        setInfo('');
        setNeedsVerify(false);
        setLoading(true);

        try {
            const cred = await signInWithEmailAndPassword(auth, email.trim(), password);
            // Hard gate: refuse login until the email is verified. We sign out
            // so the Firebase user object isn't left dangling in the tab.
            if (!cred.user.emailVerified) {
                setNeedsVerify(true);
                setError(t('login.errors.notVerified'));
                await signOut(auth);
                return;
            }
            router.push(next);
        } catch (err: any) {
            const code: string = err?.code || '';
            const msg =
                code === 'auth/invalid-credential' || code === 'auth/wrong-password' || code === 'auth/user-not-found'
                    ? t('login.errors.wrongCredentials') :
                code === 'auth/too-many-requests' ? t('login.errors.tooManyRequests') :
                code === 'auth/network-request-failed' ? t('shared.networkError') :
                t('login.errors.failed');
            setError(msg);
        } finally {
            setLoading(false);
        }
    };

    // "Resend" clicks after a failed unverified login — sign in silently just
    // to grab the user object, ship a new verification email, then sign out.
    const handleResend = async () => {
        setError('');
        setInfo('');
        if (!email || !password) {
            setError(t('login.errors.resendNeedsCredentials'));
            return;
        }
        setLoading(true);
        try {
            const cred = await signInWithEmailAndPassword(auth, email.trim(), password);
            await sendEmailVerification(cred.user, {
                url: `${window.location.origin}/login?verified=1`,
            });
            await signOut(auth);
            setInfo('login.info.verificationSent');
            setNeedsVerify(false);
        } catch {
            setError(t('login.errors.resendFailed'));
        } finally {
            setLoading(false);
        }
    };

    const handleForgot = async () => {
        setError('');
        setInfo('');
        if (!email) {
            setError(t('login.errors.forgotNeedsEmail'));
            return;
        }
        setLoading(true);
        try {
            await sendPasswordResetEmail(auth, email.trim());
            setInfo('login.info.resetSent');
        } catch {
            // Firebase deliberately doesn't tell us if the email exists (to
            // avoid enumeration), so show the same success message either
            // way for security.
            setInfo('login.info.resetMaybeSent');
        } finally {
            setLoading(false);
        }
    };

    return (
        <div className="min-h-screen flex items-center justify-center p-4 bg-surface-muted relative">
            <div className="absolute top-4 right-4 flex items-center gap-2">
                <LanguageSwitcher />
                <ThemeToggle />
            </div>
            <div className="max-w-md w-full bg-surface rounded-2xl shadow-soft p-8 border border-surface-border">
                <div className="text-center mb-8">
                    <div className="w-12 h-12 rounded-xl bg-white mx-auto mb-4 flex items-center justify-center shadow-soft overflow-hidden">
                        {/* eslint-disable-next-line @next/next/no-img-element */}
                        <img src="/logo.png" alt="Relay" className="w-full h-full object-cover scale-150" />
                    </div>
                    <h2 className="text-2xl font-semibold text-ink">{t('login.title')}</h2>
                    <p className="text-ink-soft mt-1 text-sm">{t('login.subtitle')}</p>
                </div>

                {info && (
                    <div className="bg-emerald-50 text-emerald-700 p-3 rounded-lg mb-6 text-sm border border-emerald-100 text-center">
                        {t(info)}
                    </div>
                )}
                {error && (
                    <div className="bg-red-50 text-red-600 p-3 rounded-lg mb-6 text-sm border border-red-100 text-center">
                        {error}
                        {needsVerify && (
                            <button
                                type="button"
                                onClick={handleResend}
                                className="block mx-auto mt-2 text-red-700 font-semibold underline hover:no-underline"
                            >
                                {t('login.resendVerification')}
                            </button>
                        )}
                    </div>
                )}

                <form onSubmit={handleSubmit} className="space-y-5">
                    <div>
                        <label className="block text-sm font-medium text-ink-muted mb-1.5">{t('shared.emailLabel')}</label>
                        <input
                            type="email"
                            required
                            className="w-full px-4 py-2.5 bg-surface border border-surface-border rounded-lg focus:ring-2 focus:ring-brand-200 focus:border-brand-400 focus:outline-none text-ink transition-colors"
                            value={email}
                            onChange={e => setEmail(e.target.value)}
                        />
                    </div>
                    <div>
                        <div className="flex items-center justify-between mb-1.5">
                            <label className="block text-sm font-medium text-ink-muted">{t('shared.passwordLabel')}</label>
                            <button type="button" onClick={handleForgot} className="text-xs text-brand-600 hover:text-brand-700 hover:underline">
                                {t('login.forgotPassword')}
                            </button>
                        </div>
                        <input
                            type="password"
                            required
                            className="w-full px-4 py-2.5 bg-surface border border-surface-border rounded-lg focus:ring-2 focus:ring-brand-200 focus:border-brand-400 focus:outline-none text-ink transition-colors"
                            value={password}
                            onChange={e => setPassword(e.target.value)}
                        />
                    </div>
                    <button
                        type="submit"
                        disabled={loading}
                        className="w-full py-2.5 px-4 bg-brand-500 hover:bg-brand-600 text-white font-semibold rounded-lg shadow-soft transition-colors disabled:opacity-50"
                    >
                        {loading ? t('login.submitting') : t('login.submit')}
                    </button>
                </form>

                <div className="my-6 flex items-center gap-3">
                    <div className="flex-1 h-px bg-surface-border" />
                    <span className="text-xs text-ink-soft uppercase tracking-wide">{t('shared.or')}</span>
                    <div className="flex-1 h-px bg-surface-border" />
                </div>

                <GoogleSignInButton redirectTo={next} onError={setError} />

                <p className="mt-8 text-center text-sm text-ink-soft">
                    {t.rich('login.noAccount', {
                        link: chunks => <Link href={withNext('/register', searchParams.get('next'))} className="text-brand-600 hover:text-brand-700 font-medium hover:underline">{chunks}</Link>,
                    })}
                </p>
            </div>
        </div>
    );
}

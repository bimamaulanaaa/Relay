'use client';

import { Suspense, useEffect, useRef, useState } from 'react';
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
import { Logo } from '@/components/Logo';
import { Button, Card, CardBody, CardFooter, Field, Input, Notice, linkClasses } from '@/components/ui';
import { safeNext, withNext } from '@/lib/nextPath';
import { useT } from '@/lib/i18n/client';
import { cn } from '@/lib/utils';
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
    // Which Firebase call is in flight. Any of them blocks the others (as one
    // `loading` flag did); only the button that started it shows progress, so
    // "Sedang masuk…" never appears while a reset or verification email is sent.
    const [busy, setBusy] = useState<'signIn' | 'resend' | 'forgot' | null>(null);
    const [needsVerify, setNeedsVerify] = useState(false);
    // "Forgot password" with an empty email is a problem with that one field,
    // so it is shown under the field rather than in the banner.
    const [emailError, setEmailError] = useState('');
    const emailRef = useRef<HTMLInputElement>(null);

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
        setEmailError('');
        setNeedsVerify(false);
        setBusy('signIn');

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
            setBusy(null);
        }
    };

    // "Resend" clicks after a failed unverified login — sign in silently just
    // to grab the user object, ship a new verification email, then sign out.
    // The error stays set while this runs: it keeps the danger Notice, and the
    // resend Button inside it, mounted, so the button shows "Mengirim ulang…"
    // and keeps keyboard focus. Only success clears it.
    const handleResend = async () => {
        setInfo('');
        setEmailError('');
        if (!email || !password) {
            setError(t('login.errors.resendNeedsCredentials'));
            return;
        }
        setBusy('resend');
        try {
            const cred = await signInWithEmailAndPassword(auth, email.trim(), password);
            await sendEmailVerification(cred.user, {
                url: `${window.location.origin}/login?verified=1`,
            });
            await signOut(auth);
            setError('');
            setNeedsVerify(false);
            setInfo('login.info.verificationSent');
        } catch {
            setError(t('login.errors.resendFailed'));
        } finally {
            setBusy(null);
        }
    };

    const handleForgot = async () => {
        setError('');
        setInfo('');
        setEmailError('');
        // The banner is about to hold a reset message, never the resend button.
        setNeedsVerify(false);
        if (!email.trim()) {
            setEmailError(t('login.errors.forgotNeedsEmail'));
            emailRef.current?.focus();
            return;
        }
        setBusy('forgot');
        try {
            await sendPasswordResetEmail(auth, email.trim());
            // Resolving doesn't prove an email went out: with Firebase's email
            // enumeration protection on, unknown addresses resolve too. So say
            // only what we know, in a neutral tone.
            setInfo('login.info.resetMaybeSent');
        } catch (err: any) {
            const code: string = err?.code || '';
            if (code === 'auth/user-not-found') {
                // Projects without enumeration protection reject unknown
                // addresses. Answer exactly as above so the page doesn't
                // reveal who has an account.
                setInfo('login.info.resetMaybeSent');
            } else if (code === 'auth/invalid-email' || code === 'auth/missing-email') {
                setEmailError(t('shared.invalidEmail'));
                emailRef.current?.focus();
            } else {
                // Nothing was sent, so don't suggest it was.
                setError(
                    code === 'auth/network-request-failed' ? t('shared.networkError') :
                    code === 'auth/too-many-requests' ? t('login.errors.tooManyRequests') :
                    t('login.errors.resetFailed'),
                );
            }
        } finally {
            setBusy(null);
        }
    };

    // Info notices: confirmations of what Firebase actually did are success;
    // the enumeration-safe "if that email is registered" line is neutral.
    const infoTone = info === 'login.info.resetMaybeSent' ? 'neutral' : 'success';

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
                <Card className="w-full max-w-md">
                    {/* CardHeader only renders h2/h3; this page's one h1 uses the same layout. */}
                    <div className="px-5 pt-5">
                        <h1 className="text-lg font-semibold text-ink">{t('login.title')}</h1>
                        <p className="mt-1 text-sm text-ink-soft">{t('login.subtitle')}</p>
                    </div>

                    <CardBody className="space-y-4">
                        {info && (
                            <Notice tone={infoTone} role="status">
                                {t(info)}
                            </Notice>
                        )}
                        {error && (
                            <Notice
                                tone="danger"
                                role="alert"
                                action={needsVerify && (
                                    <Button
                                        size="sm"
                                        onClick={handleResend}
                                        loading={busy === 'resend'}
                                        disabled={busy !== null && busy !== 'resend'}
                                    >
                                        {busy === 'resend' ? t('login.resending') : t('login.resendVerification')}
                                    </Button>
                                )}
                            >
                                {error}
                            </Notice>
                        )}

                        <form onSubmit={handleSubmit} className="space-y-4">
                            <Field label={t('shared.emailLabel')} required error={emailError || undefined}>
                                <Input
                                    ref={emailRef}
                                    type="email"
                                    autoComplete="email"
                                    value={email}
                                    onChange={e => {
                                        setEmail(e.target.value);
                                        if (emailError) setEmailError('');
                                    }}
                                />
                            </Field>
                            <Field
                                label={t('shared.passwordLabel')}
                                required
                                labelAction={
                                    <button
                                        type="button"
                                        onClick={handleForgot}
                                        disabled={busy !== null}
                                        aria-busy={busy === 'forgot' || undefined}
                                        className={cn(linkClasses, 'text-sm disabled:cursor-not-allowed')}
                                    >
                                        {busy === 'forgot' ? t('login.forgotSending') : t('login.forgotPassword')}
                                    </button>
                                }
                            >
                                <Input
                                    type="password"
                                    autoComplete="current-password"
                                    value={password}
                                    onChange={e => setPassword(e.target.value)}
                                />
                            </Field>
                            <Button
                                type="submit"
                                variant="primary"
                                fullWidth
                                loading={busy === 'signIn'}
                                disabled={busy !== null && busy !== 'signIn'}
                            >
                                {busy === 'signIn' ? t('login.submitting') : t('login.submit')}
                            </Button>
                        </form>

                        <div className="flex items-center gap-3">
                            <span aria-hidden className="flex-1 border-t" />
                            <span className="text-xs text-ink-soft">{t('shared.or')}</span>
                            <span aria-hidden className="flex-1 border-t" />
                        </div>

                        <GoogleSignInButton redirectTo={next} onError={setError} />
                    </CardBody>

                    <CardFooter className="sm:justify-center">
                        <p className="text-center text-sm text-ink-soft">
                            {t.rich('login.noAccount', {
                                link: chunks => (
                                    <Link href={withNext('/register', searchParams.get('next'))} className={linkClasses}>
                                        {chunks}
                                    </Link>
                                ),
                            })}
                        </p>
                    </CardFooter>
                </Card>
            </main>

            <AuthFooter />
        </div>
    );
}

// Same footer as the other standalone pages (register, verify email): only
// links to pages that exist, no invented company details.
function AuthFooter() {
    const tc = useT('common');
    const linkClass = 'rounded-badge py-1 text-ink-soft underline-offset-2 transition-colors hover:text-ink hover:underline focus-ring';
    return (
        <footer className="flex flex-wrap justify-center gap-x-4 gap-y-1 px-4 py-5 text-sm">
            <Link href="/privacy" className={linkClass}>{tc('links.privacy')}</Link>
            <Link href="/terms" className={linkClass}>{tc('links.terms')}</Link>
            <Link href="/contact" className={linkClass}>{tc('links.contact')}</Link>
        </footer>
    );
}

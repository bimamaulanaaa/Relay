'use client';

import { Suspense, useId, useMemo, useState } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import Link from 'next/link';
import zxcvbn from 'zxcvbn';
import { Check, Circle } from 'lucide-react';
import {
    createUserWithEmailAndPassword,
    sendEmailVerification,
    updateProfile,
    signOut,
} from 'firebase/auth';
import { auth } from '@/lib/firebase';
import ThemeToggle from '@/components/ThemeToggle';
import GoogleSignInButton from '@/components/GoogleSignInButton';
import LanguageSwitcher from '@/components/LanguageSwitcher';
import { Logo } from '@/components/Logo';
import { Button, Card, CardBody, CardFooter, Field, Input, Notice, ProgressBar, linkClasses } from '@/components/ui';
import { cn } from '@/lib/utils';
import { safeNext, withNext } from '@/lib/nextPath';
import { useI18n, useT } from '@/lib/i18n/client';
import type { TKey } from '@/lib/i18n/types';

// Password rules enforced client-side (Firebase itself accepts anything ≥6).
// The zxcvbn score adds a second dimension: even a rule-compliant password
// like "password1" scores 0 and is rejected. Score is 0..4; require ≥2.
const MIN_PW_LENGTH = 8;
const MIN_ZXCVBN_SCORE = 2;

// zxcvbn score 0..4 -> label and meter tone. Below MIN_ZXCVBN_SCORE is
// rejected (danger); the minimum itself is accepted but only fair (warning).
const strengthMeta = [
    { level: 'veryWeak',   tone: 'danger' },
    { level: 'weak',       tone: 'danger' },
    { level: 'fair',       tone: 'warning' },
    { level: 'strong',     tone: 'success' },
    { level: 'veryStrong', tone: 'success' },
] as const;

// zxcvbn only speaks English, so its warning text is matched back to our keys.
const ZXCVBN_WARNING_KEY: Record<string, TKey<'auth'>> = {
    'Straight rows of keys are easy to guess': 'register.warnings.straightRow',
    'Short keyboard patterns are easy to guess': 'register.warnings.shortKeyboardPattern',
    'Repeats like "aaa" are easy to guess': 'register.warnings.repeatedChar',
    'Repeats like "abcabcabc" are only slightly harder to guess than "abc"': 'register.warnings.repeatedPattern',
    'Sequences like abc or 6543 are easy to guess': 'register.warnings.sequence',
    'Recent years are easy to guess': 'register.warnings.recentYear',
    'Dates are often easy to guess': 'register.warnings.date',
    'This is a top-10 common password': 'register.warnings.top10',
    'This is a top-100 common password': 'register.warnings.top100',
    'This is a very common password': 'register.warnings.veryCommon',
    'This is similar to a commonly used password': 'register.warnings.similarToCommon',
    'A word by itself is easy to guess': 'register.warnings.singleWord',
    'Names and surnames by themselves are easy to guess': 'register.warnings.namesAlone',
    'Common names and surnames are easy to guess': 'register.warnings.commonNames',
};

// useSearchParams() opts this page out of static generation; Next.js requires a
// Suspense boundary around it during the build's page-info pass.
export default function RegisterPage() {
    return (
        <Suspense fallback={null}>
            <Register />
        </Suspense>
    );
}

function Register() {
    const router = useRouter();
    const t = useT('auth');
    const { locale } = useI18n();
    // Preserved when arriving from a pricing CTA, so signup can land on checkout.
    const searchParams = useSearchParams();
    const [name, setName] = useState('');
    const [email, setEmail] = useState('');
    const [password, setPassword] = useState('');
    const [error, setError] = useState('');
    const [loading, setLoading] = useState(false);
    const checksId = useId();

    // zxcvbn is heavyweight, so score only when the user has actually started
    // typing. We also feed name/email as "user inputs" so it penalises
    // passwords that just echo the user's own details.
    const strength = useMemo(() => {
        if (!password) return null;
        return zxcvbn(password, [name, email].filter(Boolean));
    }, [password, name, email]);

    const meetsLength = password.length >= MIN_PW_LENGTH;
    const hasLetter = /[A-Za-z]/.test(password);
    const hasNumber = /\d/.test(password);
    const scoreOK = strength ? strength.score >= MIN_ZXCVBN_SCORE : false;
    const passwordOK = meetsLength && hasLetter && hasNumber && scoreOK;

    // An unmapped warning (a future zxcvbn release) is still useful in English
    // but would be the only English line on an Indonesian form, so drop it there.
    // The warning explains the unmet "not easy to guess" rule, so it only shows
    // while that rule is unmet: zxcvbn also warns at the accepted score 2, and
    // "similar to a common password" next to a ticked rule reads as a contradiction.
    const rawWarning = scoreOK ? '' : strength?.feedback.warning || '';
    const warningKey = ZXCVBN_WARNING_KEY[rawWarning];
    const strengthWarning = warningKey ? t(warningKey) : locale === 'en' ? rawWarning : '';

    const handleSubmit = async (e: React.FormEvent) => {
        e.preventDefault();
        setError('');

        if (!passwordOK) {
            setError(t('register.errors.weakPassword'));
            return;
        }

        setLoading(true);
        try {
            const cred = await createUserWithEmailAndPassword(auth, email.trim(), password);
            if (name.trim()) {
                try { await updateProfile(cred.user, { displayName: name.trim() }); } catch { /* non-fatal */ }
            }
            await sendEmailVerification(cred.user, {
                url: `${window.location.origin}/login?verified=1`,
            });
            // Sign out immediately so the user can't skip verification by just
            // navigating away — the hard gate on the backend would reject
            // them anyway, but signing out makes the UX explicit.
            await signOut(auth);
            router.push(withNext(`/verify-email?email=${encodeURIComponent(email.trim())}`, searchParams?.get('next')));
        } catch (err: any) {
            const code: string = err?.code || '';
            const msg =
                code === 'auth/email-already-in-use' ? t('register.errors.emailInUse') :
                code === 'auth/invalid-email' ? t('shared.invalidEmail') :
                code === 'auth/weak-password' ? t('register.errors.passwordTooWeak') :
                code === 'auth/network-request-failed' ? t('shared.networkError') :
                t('register.errors.failed');
            setError(msg);
        } finally {
            setLoading(false);
        }
    };

    const rules = [
        { ok: meetsLength, label: t('register.rules.length', { min: MIN_PW_LENGTH }) },
        { ok: hasLetter, label: t('register.rules.letter') },
        { ok: hasNumber, label: t('register.rules.number') },
        { ok: scoreOK, label: t('register.rules.notGuessable') },
    ];
    const meta = strength ? strengthMeta[strength.score] : null;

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
                        <h1 className="text-lg font-semibold text-ink">{t('register.title')}</h1>
                        <p className="mt-1 text-sm text-ink-soft">{t('register.subtitle')}</p>
                    </div>

                    <CardBody className="space-y-4">
                        {error && (
                            <Notice tone="danger" role="alert">
                                {error}
                            </Notice>
                        )}

                        <form onSubmit={handleSubmit} className="space-y-4">
                            <Field label={t('register.nameLabel')} required>
                                <Input
                                    type="text"
                                    autoComplete="name"
                                    placeholder={t('register.namePlaceholder')}
                                    value={name}
                                    onChange={e => setName(e.target.value)}
                                />
                            </Field>
                            <Field label={t('shared.emailLabel')} required>
                                <Input
                                    type="email"
                                    autoComplete="email"
                                    placeholder={t('register.emailPlaceholder')}
                                    value={email}
                                    onChange={e => setEmail(e.target.value)}
                                />
                            </Field>
                            <Field
                                label={t('shared.passwordLabel')}
                                required
                                hint={password ? undefined : t('register.passwordHint', { min: MIN_PW_LENGTH })}
                            >
                                <Input
                                    type="password"
                                    autoComplete="new-password"
                                    minLength={MIN_PW_LENGTH}
                                    aria-describedby={password ? `${checksId}-rules` : undefined}
                                    value={password}
                                    onChange={e => setPassword(e.target.value)}
                                />
                                {password && strength && meta && (
                                    <div className="mt-3 space-y-3">
                                        <ProgressBar
                                            label={<span className="font-normal text-ink-muted">{t('register.strength.label')}</span>}
                                            valueText={t(`register.strength.${meta.level}`)}
                                            value={strength.score + 1}
                                            max={strengthMeta.length}
                                            tone={meta.tone}
                                        />
                                        {strengthWarning && <p className="text-sm text-ink-soft">{strengthWarning}</p>}
                                        <ul
                                            id={`${checksId}-rules`}
                                            aria-label={t('register.rules.label')}
                                            className="grid gap-x-4 gap-y-1 text-sm sm:grid-cols-2"
                                        >
                                            {rules.map(rule => (
                                                <li
                                                    key={rule.label}
                                                    className={cn('flex items-center gap-1.5', rule.ok ? 'text-ink' : 'text-ink-soft')}
                                                >
                                                    {rule.ok
                                                        ? <Check aria-hidden className="size-4 shrink-0 text-success" />
                                                        : <Circle aria-hidden className="size-4 shrink-0 p-0.5 text-ink-faint" />}
                                                    <span>
                                                        {rule.label}
                                                        <span className="sr-only">
                                                            {' '}({rule.ok ? t('register.rules.met') : t('register.rules.notMet')})
                                                        </span>
                                                    </span>
                                                </li>
                                            ))}
                                        </ul>
                                    </div>
                                )}
                            </Field>
                            <Button type="submit" variant="primary" fullWidth loading={loading} disabled={!passwordOK}>
                                {loading ? t('register.submitting') : t('register.submit')}
                            </Button>
                        </form>

                        <div className="flex items-center gap-3">
                            <span aria-hidden className="flex-1 border-t" />
                            <span className="text-xs text-ink-soft">{t('shared.or')}</span>
                            <span aria-hidden className="flex-1 border-t" />
                        </div>

                        <GoogleSignInButton redirectTo={safeNext(searchParams?.get('next'), '/onboarding')} onError={setError} />

                        <p className="text-sm text-ink-soft">
                            {t.rich('register.agree', {
                                terms: chunks => <Link href="/terms" className={linkClasses}>{chunks}</Link>,
                                privacy: chunks => <Link href="/privacy" className={linkClasses}>{chunks}</Link>,
                            })}
                        </p>
                    </CardBody>

                    <CardFooter className="sm:justify-center">
                        <p className="text-center text-sm text-ink-soft">
                            {t.rich('register.haveAccount', {
                                link: chunks => (
                                    <Link href={withNext('/login', searchParams?.get('next'))} className={linkClasses}>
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

// Same footer as the other standalone pages (login, verify email): only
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

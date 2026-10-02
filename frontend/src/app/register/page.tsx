'use client';

import { Suspense, useMemo, useState } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import Link from 'next/link';
import zxcvbn from 'zxcvbn';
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
import { safeNext, withNext } from '@/lib/nextPath';
import { useI18n, useT } from '@/lib/i18n/client';
import type { TKey } from '@/lib/i18n/types';

// Password rules enforced client-side (Firebase itself accepts anything ≥6).
// The zxcvbn score adds a second dimension: even a rule-compliant password
// like "password1" scores 0 and is rejected. Score is 0..4; require ≥2.
const MIN_PW_LENGTH = 8;
const MIN_ZXCVBN_SCORE = 2;

const strengthMeta = [
    { level: 'veryWeak',    color: 'bg-red-500',    text: 'text-red-600' },
    { level: 'weak',        color: 'bg-orange-500', text: 'text-orange-600' },
    { level: 'fair',        color: 'bg-amber-500',  text: 'text-amber-600' },
    { level: 'strong',      color: 'bg-emerald-500',text: 'text-emerald-600' },
    { level: 'veryStrong',  color: 'bg-emerald-600',text: 'text-emerald-700' },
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
    const rawWarning = strength?.feedback.warning || '';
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
                code === 'auth/invalid-email' ? t('register.errors.invalidEmail') :
                code === 'auth/weak-password' ? t('register.errors.passwordTooWeak') :
                code === 'auth/network-request-failed' ? t('shared.networkError') :
                t('register.errors.failed');
            setError(msg);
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
                    <h2 className="text-2xl font-semibold text-ink">{t('register.title')}</h2>
                    <p className="text-ink-soft mt-1 text-sm">{t('register.subtitle')}</p>
                </div>

                {error && (
                    <div className="bg-red-50 text-red-600 p-3 rounded-lg mb-6 text-sm border border-red-100 text-center">
                        {error}
                    </div>
                )}

                <form onSubmit={handleSubmit} className="space-y-4">
                    <div>
                        <label className="block text-sm font-medium text-ink-muted mb-1.5">{t('register.nameLabel')}</label>
                        <input
                            type="text"
                            required
                            placeholder={t('register.namePlaceholder')}
                            className="w-full px-4 py-2.5 bg-surface border border-surface-border rounded-lg focus:ring-2 focus:ring-brand-200 focus:border-brand-400 focus:outline-none text-ink transition-colors placeholder:text-ink-faint"
                            value={name}
                            onChange={e => setName(e.target.value)}
                        />
                    </div>
                    <div>
                        <label className="block text-sm font-medium text-ink-muted mb-1.5">{t('shared.emailLabel')}</label>
                        <input
                            type="email"
                            required
                            placeholder={t('register.emailPlaceholder')}
                            className="w-full px-4 py-2.5 bg-surface border border-surface-border rounded-lg focus:ring-2 focus:ring-brand-200 focus:border-brand-400 focus:outline-none text-ink transition-colors placeholder:text-ink-faint"
                            value={email}
                            onChange={e => setEmail(e.target.value)}
                        />
                    </div>
                    <div>
                        <label className="block text-sm font-medium text-ink-muted mb-1.5">{t('shared.passwordLabel')}</label>
                        <input
                            type="password"
                            required
                            minLength={MIN_PW_LENGTH}
                            placeholder={t('register.passwordPlaceholder', { min: MIN_PW_LENGTH })}
                            className="w-full px-4 py-2.5 bg-surface border border-surface-border rounded-lg focus:ring-2 focus:ring-brand-200 focus:border-brand-400 focus:outline-none text-ink transition-colors placeholder:text-ink-faint"
                            value={password}
                            onChange={e => setPassword(e.target.value)}
                        />
                        {password && strength && (
                            <div className="mt-2">
                                <div className="flex gap-1 h-1.5">
                                    {[0,1,2,3,4].map(i => (
                                        <div
                                            key={i}
                                            className={
                                                'flex-1 rounded-full transition-colors ' +
                                                (i <= strength.score ? strengthMeta[strength.score].color : 'bg-surface-muted')
                                            }
                                        />
                                    ))}
                                </div>
                                <div className="flex items-center justify-between mt-1.5 text-[11px]">
                                    <span className={'font-semibold ' + strengthMeta[strength.score].text}>
                                        {t(`register.strength.${strengthMeta[strength.score].level}`)}
                                    </span>
                                    {strengthWarning && (
                                        <span className="text-ink-soft">{strengthWarning}</span>
                                    )}
                                </div>
                                <ul className="mt-2 space-y-0.5 text-[11px] text-ink-soft">
                                    <li className={meetsLength ? 'text-emerald-600' : ''}>{meetsLength ? '✓' : '•'} {t('register.rules.length', { min: MIN_PW_LENGTH })}</li>
                                    <li className={hasLetter ? 'text-emerald-600' : ''}>{hasLetter ? '✓' : '•'} {t('register.rules.letter')}</li>
                                    <li className={hasNumber ? 'text-emerald-600' : ''}>{hasNumber ? '✓' : '•'} {t('register.rules.number')}</li>
                                    <li className={scoreOK ? 'text-emerald-600' : ''}>{scoreOK ? '✓' : '•'} {t('register.rules.notGuessable')}</li>
                                </ul>
                            </div>
                        )}
                    </div>
                    <button
                        type="submit"
                        disabled={loading || !passwordOK}
                        className="w-full py-2.5 px-4 bg-brand-500 hover:bg-brand-600 text-white font-semibold rounded-lg shadow-soft transition-colors disabled:opacity-50 disabled:cursor-not-allowed mt-2"
                    >
                        {loading ? t('register.submitting') : t('register.submit')}
                    </button>
                </form>

                <div className="my-6 flex items-center gap-3">
                    <div className="flex-1 h-px bg-surface-border" />
                    <span className="text-xs text-ink-soft uppercase tracking-wide">{t('shared.or')}</span>
                    <div className="flex-1 h-px bg-surface-border" />
                </div>

                <GoogleSignInButton redirectTo={safeNext(searchParams?.get('next'), '/onboarding')} onError={setError} />

                <p className="mt-8 text-center text-sm text-ink-soft">
                    {t.rich('register.haveAccount', {
                        link: chunks => <Link href={withNext('/login', searchParams?.get('next'))} className="text-brand-600 hover:text-brand-700 font-medium hover:underline">{chunks}</Link>,
                    })}
                </p>
            </div>
        </div>
    );
}

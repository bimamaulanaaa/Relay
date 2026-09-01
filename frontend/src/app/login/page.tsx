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
import { safeNext, withNext } from '@/lib/nextPath';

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
    // Where to land after signing in. Set by e.g. the homepage pricing CTA so a
    // visitor who picked a plan goes straight to checkout instead of the inbox.
    const next = safeNext(searchParams.get('next'));
    const [email, setEmail] = useState('');
    const [password, setPassword] = useState('');
    const [error, setError] = useState('');
    const [info, setInfo] = useState('');
    const [loading, setLoading] = useState(false);
    const [needsVerify, setNeedsVerify] = useState(false);

    // "?verified=1" is set by Firebase's email verification link redirect.
    useEffect(() => {
        if (searchParams.get('verified') === '1') {
            setInfo('Email verified — you can sign in now.');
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
                setError('Please verify your email before signing in.');
                await signOut(auth);
                return;
            }
            router.push(next);
        } catch (err: any) {
            const code: string = err?.code || '';
            const msg =
                code === 'auth/invalid-credential' || code === 'auth/wrong-password' || code === 'auth/user-not-found'
                    ? 'Incorrect email or password.' :
                code === 'auth/too-many-requests' ? 'Too many attempts — try again in a few minutes.' :
                code === 'auth/network-request-failed' ? 'Network error — check your connection.' :
                'Sign in failed. Please try again.';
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
            setError('Enter your email and password first, then click Resend.');
            return;
        }
        setLoading(true);
        try {
            const cred = await signInWithEmailAndPassword(auth, email.trim(), password);
            await sendEmailVerification(cred.user, {
                url: `${window.location.origin}/login?verified=1`,
            });
            await signOut(auth);
            setInfo('Verification email sent — check your inbox.');
            setNeedsVerify(false);
        } catch {
            setError('Could not resend right now. Try again in a moment.');
        } finally {
            setLoading(false);
        }
    };

    const handleForgot = async () => {
        setError('');
        setInfo('');
        if (!email) {
            setError('Enter your email above first, then click "Forgot password".');
            return;
        }
        setLoading(true);
        try {
            await sendPasswordResetEmail(auth, email.trim());
            setInfo('Password reset email sent — check your inbox.');
        } catch {
            // Firebase deliberately doesn't tell us if the email exists (to
            // avoid enumeration), so show the same success message either
            // way for security.
            setInfo('If that email is registered, a reset link is on its way.');
        } finally {
            setLoading(false);
        }
    };

    return (
        <div className="min-h-screen flex items-center justify-center p-4 bg-surface-muted relative">
            <div className="absolute top-4 right-4">
                <ThemeToggle />
            </div>
            <div className="max-w-md w-full bg-surface rounded-2xl shadow-soft p-8 border border-surface-border">
                <div className="text-center mb-8">
                    <div className="w-12 h-12 rounded-xl bg-white mx-auto mb-4 flex items-center justify-center shadow-soft overflow-hidden">
                        {/* eslint-disable-next-line @next/next/no-img-element */}
                        <img src="/logo.png" alt="Relay" className="w-full h-full object-cover scale-150" />
                    </div>
                    <h2 className="text-2xl font-semibold text-ink">Sign In</h2>
                    <p className="text-ink-soft mt-1 text-sm">Welcome back to Relay</p>
                </div>

                {info && (
                    <div className="bg-emerald-50 text-emerald-700 p-3 rounded-lg mb-6 text-sm border border-emerald-100 text-center">
                        {info}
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
                                Resend verification email
                            </button>
                        )}
                    </div>
                )}

                <form onSubmit={handleSubmit} className="space-y-5">
                    <div>
                        <label className="block text-sm font-medium text-ink-muted mb-1.5">Email Address</label>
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
                            <label className="block text-sm font-medium text-ink-muted">Password</label>
                            <button type="button" onClick={handleForgot} className="text-xs text-brand-600 hover:text-brand-700 hover:underline">
                                Forgot password?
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
                        {loading ? 'Authenticating…' : 'Sign In'}
                    </button>
                </form>

                <div className="my-6 flex items-center gap-3">
                    <div className="flex-1 h-px bg-surface-border" />
                    <span className="text-xs text-ink-soft uppercase tracking-wide">or</span>
                    <div className="flex-1 h-px bg-surface-border" />
                </div>

                <GoogleSignInButton redirectTo={next} onError={setError} />

                <p className="mt-8 text-center text-sm text-ink-soft">
                    Don&apos;t have an account? <Link href={withNext('/register', searchParams.get('next'))} className="text-brand-600 hover:text-brand-700 font-medium hover:underline">Create one</Link>
                </p>
            </div>
        </div>
    );
}

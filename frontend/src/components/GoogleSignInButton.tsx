'use client';

// Firebase-flavoured Google sign-in. The old GSI script + custom /auth/google
// backend endpoint is gone — Firebase's signInWithPopup handles the OAuth
// dance client-side and the backend middleware provisions the workspace on
// the first authenticated call.

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { GoogleAuthProvider, signInWithPopup } from 'firebase/auth';
import { auth } from '@/lib/firebase';

interface Props {
    redirectTo?: string;
    onError?: (msg: string) => void;
}

const provider = new GoogleAuthProvider();

export default function GoogleSignInButton({ redirectTo = '/inbox', onError }: Props) {
    const router = useRouter();
    const [busy, setBusy] = useState(false);

    const handleClick = async () => {
        setBusy(true);
        try {
            await signInWithPopup(auth, provider);
            // Google accounts are always email_verified === true, so the
            // backend hard-gate lets them through immediately.
            router.push(redirectTo);
        } catch (err: any) {
            const code: string = err?.code || '';
            const friendly =
                code === 'auth/popup-closed-by-user' ? 'Sign-in cancelled.' :
                code === 'auth/popup-blocked' ? 'Popup was blocked — allow popups for this site and try again.' :
                code === 'auth/account-exists-with-different-credential' ? 'That email is already registered with a password. Sign in with your password instead.' :
                'Google sign-in failed. Please try again.';
            if (onError) onError(friendly); else console.error(friendly, err);
        } finally {
            setBusy(false);
        }
    };

    return (
        <button
            type="button"
            onClick={handleClick}
            disabled={busy}
            className="w-full flex items-center justify-center gap-3 py-2.5 px-4 bg-surface border border-surface-border hover:bg-surface-muted text-ink font-medium rounded-lg transition-colors disabled:opacity-50"
        >
            {/* Inline Google G logo (SVG, no external asset) */}
            <svg width="18" height="18" viewBox="0 0 18 18" xmlns="http://www.w3.org/2000/svg" aria-hidden>
                <path d="M17.64 9.2c0-.63-.06-1.25-.17-1.84H9v3.48h4.84a4.14 4.14 0 01-1.8 2.72v2.26h2.92c1.7-1.57 2.68-3.88 2.68-6.62z" fill="#4285F4" />
                <path d="M9 18c2.43 0 4.47-.8 5.96-2.18l-2.92-2.26c-.81.54-1.84.86-3.04.86-2.34 0-4.32-1.58-5.03-3.7H.98v2.33A9 9 0 009 18z" fill="#34A853" />
                <path d="M3.97 10.72A5.4 5.4 0 013.68 9c0-.6.1-1.18.29-1.72V4.95H.98A9 9 0 000 9c0 1.45.35 2.83.98 4.05l2.99-2.33z" fill="#FBBC05" />
                <path d="M9 3.58c1.32 0 2.5.45 3.44 1.35l2.58-2.58C13.46.89 11.43 0 9 0A9 9 0 00.98 4.95l2.99 2.33C4.68 5.16 6.66 3.58 9 3.58z" fill="#EA4335" />
            </svg>
            {busy ? 'Signing in…' : 'Continue with Google'}
        </button>
    );
}

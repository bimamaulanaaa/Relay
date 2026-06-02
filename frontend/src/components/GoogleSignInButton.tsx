'use client';

import { useEffect, useRef, useState } from 'react';
import { useRouter } from 'next/navigation';
import api from '@/lib/api';

declare global {
    interface Window {
        google?: any;
    }
}

const GSI_SRC = 'https://accounts.google.com/gsi/client';

function loadGoogleScript(): Promise<void> {
    return new Promise((resolve, reject) => {
        if (typeof window === 'undefined') {
            reject(new Error('Not in browser'));
            return;
        }
        if (window.google?.accounts?.id) {
            resolve();
            return;
        }
        const existing = document.querySelector(`script[src="${GSI_SRC}"]`) as HTMLScriptElement | null;
        if (existing) {
            existing.addEventListener('load', () => resolve(), { once: true });
            existing.addEventListener('error', () => reject(new Error('Failed to load Google script')), { once: true });
            return;
        }
        const script = document.createElement('script');
        script.src = GSI_SRC;
        script.async = true;
        script.defer = true;
        script.onload = () => resolve();
        script.onerror = () => reject(new Error('Failed to load Google script'));
        document.head.appendChild(script);
    });
}

interface Props {
    redirectTo?: string;
    workspaceName?: string;
    onError?: (msg: string) => void;
}

export default function GoogleSignInButton({ redirectTo = '/inbox', workspaceName, onError }: Props) {
    const router = useRouter();
    const buttonRef = useRef<HTMLDivElement>(null);
    const [unavailable, setUnavailable] = useState<string | null>(null);
    const [busy, setBusy] = useState(false);

    useEffect(() => {
        let cancelled = false;

        (async () => {
            try {
                const cfgRes = await api.get('/auth/google/config');
                const clientId: string = cfgRes.data?.clientId || process.env.NEXT_PUBLIC_GOOGLE_CLIENT_ID || '';
                if (!clientId) {
                    if (!cancelled) setUnavailable('Google sign-in is not configured. Set GOOGLE_CLIENT_ID on the server.');
                    return;
                }

                await loadGoogleScript();
                if (cancelled || !buttonRef.current || !window.google?.accounts?.id) return;

                window.google.accounts.id.initialize({
                    client_id: clientId,
                    callback: async (response: { credential: string }) => {
                        setBusy(true);
                        try {
                            const res = await api.post('/auth/google', {
                                credential: response.credential,
                                workspaceName: workspaceName || undefined,
                            });
                            localStorage.setItem('token', res.data.token);
                            localStorage.setItem('agent', JSON.stringify(res.data.agent));
                            localStorage.setItem('workspace', JSON.stringify(res.data.workspace));
                            router.push(redirectTo);
                        } catch (err: any) {
                            const msg = err.response?.data?.error || 'Google sign-in failed';
                            if (onError) onError(msg);
                            else console.error(msg);
                        } finally {
                            setBusy(false);
                        }
                    },
                });

                window.google.accounts.id.renderButton(buttonRef.current, {
                    type: 'standard',
                    theme: 'outline',
                    size: 'large',
                    text: 'continue_with',
                    shape: 'rectangular',
                    logo_alignment: 'left',
                    width: buttonRef.current.clientWidth || 320,
                });
            } catch (e: any) {
                if (!cancelled) setUnavailable(e?.message || 'Failed to initialize Google sign-in');
            }
        })();

        return () => {
            cancelled = true;
        };
    }, [redirectTo, workspaceName, onError, router]);

    if (unavailable) {
        return <p className="text-xs text-ink-soft text-center">{unavailable}</p>;
    }

    return (
        <div className="w-full flex justify-center">
            <div ref={buttonRef} className={busy ? 'opacity-50 pointer-events-none' : ''} style={{ minHeight: 40, width: '100%' }} />
        </div>
    );
}

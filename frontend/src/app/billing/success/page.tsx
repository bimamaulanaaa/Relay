'use client';

// Landing page after iPaymu redirects the user back post-payment. The actual
// subscription activation happens on the backend via the webhook — this page
// just confirms and points them into the app. If the webhook was slow the
// user might see "still processing" for a moment; we poll /billing/subscription
// so the UI catches up when activation lands.

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { CheckCircle2, Loader2 } from 'lucide-react';
import api from '@/lib/api';
import { useT } from '@/lib/i18n/client';

export default function BillingSuccess() {
    const t = useT('billing');
    const [plan, setPlan] = useState<string | null>(null);
    const [attempts, setAttempts] = useState(0);

    // Poll subscription status for up to ~30s waiting for the iPaymu webhook.
    useEffect(() => {
        let stop = false;
        const check = async () => {
            if (stop) return;
            try {
                const res = await api.get<{ plan: { id: string; name: string } }>('/billing/subscription');
                if (res.data.plan.id !== 'starter') {
                    setPlan(res.data.plan.name);
                    return;
                }
            } catch { /* ignore */ }
            setAttempts(a => a + 1);
            if (attempts < 15) setTimeout(check, 2000);
        };
        check();
        return () => { stop = true; };
    }, [attempts]);

    return (
        <div className="min-h-screen flex items-center justify-center bg-surface-muted p-4">
            <div className="max-w-md w-full bg-surface rounded-2xl shadow-soft p-8 border border-surface-border text-center">
                <div className="w-14 h-14 rounded-2xl bg-emerald-500/10 text-emerald-600 mx-auto mb-5 flex items-center justify-center ring-1 ring-emerald-500/20">
                    {plan ? <CheckCircle2 className="w-7 h-7" /> : <Loader2 className="w-7 h-7 animate-spin" />}
                </div>
                <h2 className="text-2xl font-semibold text-ink mb-2">
                    {plan ? t('success.title') : t('success.confirming')}
                </h2>
                <p className="text-ink-soft text-sm leading-relaxed mb-6">
                    {plan
                        ? t.rich('success.unlocked', { plan, b: chunks => <b className="text-ink">{chunks}</b> })
                        : t('success.waiting')}
                </p>
                <Link
                    href="/inbox"
                    className="inline-block py-2.5 px-6 bg-brand-500 hover:bg-brand-600 text-white font-semibold rounded-lg shadow-soft transition-colors"
                >
                    {t('success.goToInbox')}
                </Link>
            </div>
        </div>
    );
}

'use client';

// User cancelled or the payment failed at iPaymu. No subscription state
// changed on our side (webhook wouldn't have fired). Just guide them back.

import Link from 'next/link';
import { XCircle } from 'lucide-react';
import { useT } from '@/lib/i18n/client';

export default function BillingFailed() {
    const t = useT('billing');
    return (
        <div className="min-h-screen flex items-center justify-center bg-surface-muted p-4">
            <div className="max-w-md w-full bg-surface rounded-2xl shadow-soft p-8 border border-surface-border text-center">
                <div className="w-14 h-14 rounded-2xl bg-red-500/10 text-red-600 mx-auto mb-5 flex items-center justify-center ring-1 ring-red-500/20">
                    <XCircle className="w-7 h-7" />
                </div>
                <h2 className="text-2xl font-semibold text-ink mb-2">{t('failed.title')}</h2>
                <p className="text-ink-soft text-sm leading-relaxed mb-6">
                    {t('failed.body')}
                </p>
                <div className="flex gap-3 justify-center">
                    <Link
                        href="/billing"
                        className="py-2.5 px-6 bg-brand-500 hover:bg-brand-600 text-white font-semibold rounded-lg shadow-soft transition-colors"
                    >
                        {t('failed.tryAgain')}
                    </Link>
                    <Link
                        href="/inbox"
                        className="py-2.5 px-6 bg-surface border border-surface-border hover:bg-surface-muted text-ink font-semibold rounded-lg transition-colors"
                    >
                        {t('failed.backToInbox')}
                    </Link>
                </div>
            </div>
        </div>
    );
}

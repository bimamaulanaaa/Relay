'use client';

import { Suspense } from 'react';
import { useSearchParams } from 'next/navigation';
import Sidebar from '@/components/Sidebar';
import BillingPanel from '@/components/BillingPanel';
import { PageHeader, Spinner } from '@/components/ui';
import { useT } from '@/lib/i18n/client';

export default function BillingPage() {
    const t = useT('billing');
    // The heading reuses the sidebar label so the menu and page title always match.
    const tn = useT('nav');
    return (
        <div className="flex h-screen bg-surface-muted">
            <Sidebar />
            <main className="min-w-0 flex-1 overflow-y-auto">
                <div className="mx-auto max-w-6xl px-4 py-6 sm:px-6">
                    <PageHeader title={tn('billing')} description={t('page.subtitle')} />

                    {/* useSearchParams() needs a Suspense boundary for the build's
                        static pass; keeping it tight around the panel means the
                        prerendered HTML still carries the sidebar and header. */}
                    <Suspense fallback={<Spinner label={t('page.loading')} />}>
                        <BillingFromQuery />
                    </Suspense>
                </div>
            </main>
        </div>
    );
}

// ?checkout=<plan> is the deep link from the public pricing section (carried
// through /login?next=…) and from old /settings?tab=billing bookmarks.
function BillingFromQuery() {
    const searchParams = useSearchParams();
    return <BillingPanel autoCheckout={searchParams.get('checkout')} />;
}

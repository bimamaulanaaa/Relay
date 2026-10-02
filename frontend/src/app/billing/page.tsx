'use client';

import { Suspense } from 'react';
import { useSearchParams } from 'next/navigation';
import { Loader2 } from 'lucide-react';
import Sidebar from '@/components/Sidebar';
import BillingPanel from '@/components/BillingPanel';

export default function BillingPage() {
    return (
        <div className="flex min-h-screen bg-surface-muted">
            <Sidebar />
            <main className="flex-1 p-8 overflow-y-auto">
                <div className="max-w-5xl mx-auto">
                    <header className="mb-6">
                        <h1 className="text-3xl font-bold tracking-tight text-ink">Billing</h1>
                        <p className="text-sm text-ink-soft mt-1 font-medium">Your current plan, usage limits, and upgrades.</p>
                    </header>

                    {/* useSearchParams() needs a Suspense boundary for the build's
                        static pass; keeping it tight around the panel means the
                        prerendered HTML still carries the sidebar and header. */}
                    <Suspense
                        fallback={
                            <div className="text-ink-soft flex items-center gap-2">
                                <Loader2 className="w-4 h-4 animate-spin" /> Loading plans…
                            </div>
                        }
                    >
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

import type { Metadata } from 'next';
import './globals.css';
import Toaster from '@/components/Toaster';
import { I18nProvider } from '@/lib/i18n/client';
import { getClientMessages, getLocale, getT } from '@/lib/i18n/server';

export async function generateMetadata(): Promise<Metadata> {
    const t = await getT('common');
    return {
        title: t('meta.title'),
        description: t('meta.description'),
        icons: { icon: '/logo.png' },
    };
}

const themeInitScript = `
(function() {
    try {
        var t = localStorage.getItem('theme');
        if (!t) t = window.matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light';
        if (t === 'dark') document.documentElement.classList.add('dark');
    } catch (e) {}
})();
`;

// The locale is resolved here, per request, so <html lang> and every client
// component's first render already use it. Reading the cookie makes all routes
// dynamic; that is the accepted cost of rendering the right language up front.
// Client components get only this locale's client namespaces, serialised into
// the page; router.refresh() after a language switch re-runs this layout and
// delivers the other locale's messages the same way.
export default async function RootLayout({
    children,
}: {
    children: React.ReactNode;
}) {
    const locale = await getLocale();
    return (
        <html lang={locale} suppressHydrationWarning>
            <head>
                <script dangerouslySetInnerHTML={{ __html: themeInitScript }} />
            </head>
            <body className="antialiased min-h-screen bg-surface-muted">
                <I18nProvider locale={locale} messages={getClientMessages(locale)}>
                    {children}
                    <Toaster />
                </I18nProvider>
            </body>
        </html>
    );
}

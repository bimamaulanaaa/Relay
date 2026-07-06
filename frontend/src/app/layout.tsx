import type { Metadata } from 'next';
import './globals.css';
import Toaster from '@/components/Toaster';

export const metadata: Metadata = {
    title: 'Relay - AI Customer Conversations',
    description: 'AI-powered omnichannel inbox for WhatsApp, Instagram, and more',
    icons: { icon: '/logo.png' },
};

const themeInitScript = `
(function() {
    try {
        var t = localStorage.getItem('theme');
        if (!t) t = window.matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light';
        if (t === 'dark') document.documentElement.classList.add('dark');
    } catch (e) {}
})();
`;

export default function RootLayout({
    children,
}: {
    children: React.ReactNode;
}) {
    return (
        <html lang="en" suppressHydrationWarning>
            <head>
                <script dangerouslySetInnerHTML={{ __html: themeInitScript }} />
            </head>
            <body className="antialiased min-h-screen bg-surface-muted">
                {children}
                <Toaster />
            </body>
        </html>
    );
}

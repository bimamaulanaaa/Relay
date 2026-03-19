import type { Metadata } from 'next';
import './globals.css';

export const metadata: Metadata = {
    title: 'SatuChat - Omnichannel Platform',
    description: 'Enterprise omnichannel inbox for WhatsApp, Instagram, and more',
};

export default function RootLayout({
    children,
}: {
    children: React.ReactNode;
}) {
    return (
        <html lang="en">
            <body className="antialiased min-h-screen bg-gray-50">{children}</body>
        </html>
    );
}

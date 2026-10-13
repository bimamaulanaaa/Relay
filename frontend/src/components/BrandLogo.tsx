'use client';

import { Globe } from 'lucide-react';

// Inline SVG marks of other companies' products (Gmail, Google Sheets, Google
// Docs), vendored so nothing loads from a CDN. They keep their own colours:
// this is the one place other brands' colours are allowed (DESIGN.md, Icons).
// Unknown providers get a neutral Globe icon. 16px by default, like every icon.

interface Props {
    providerId: string;
    className?: string;
}

const Wrapper = ({ children, className = 'size-4' }: { children: React.ReactNode; className?: string }) => (
    <svg viewBox="0 0 24 24" xmlns="http://www.w3.org/2000/svg" className={className} aria-hidden>
        {children}
    </svg>
);

const ICONS: Record<string, (className?: string) => React.ReactElement> = {
    GMAIL: (className) => (
        <Wrapper className={className}>
            <path
                fill="#EA4335"
                d="M24 5.457v13.909c0 .904-.732 1.636-1.636 1.636h-3.819V11.73L12 16.64l-6.545-4.91v9.273H1.636A1.636 1.636 0 0 1 0 19.366V5.457c0-2.023 2.309-3.178 3.927-1.964L5.455 4.64 12 9.548l6.545-4.91 1.528-1.145C21.69 2.28 24 3.434 24 5.457Z"
            />
        </Wrapper>
    ),

    GOOGLE_SHEETS: (className) => (
        <Wrapper className={className}>
            <path fill="#0F9D58" d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8l-6-6Z" />
            <path fill="#57BB8A" d="M14 2v6h6l-6-6Z" />
            <path fill="#F1F1F1" d="M7.5 11h9v8h-9v-8Zm1.5 1.5v1.5h2.5v-1.5H9Zm0 3v1.5h2.5v-1.5H9Zm4 0v1.5H15v-1.5h-2Zm0-3v1.5H15v-1.5h-2Z" />
        </Wrapper>
    ),

    GOOGLE_DOCS: (className) => (
        <Wrapper className={className}>
            <path fill="#4285F4" d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8l-6-6Z" />
            <path fill="#A1C2FA" d="M14 2v6h6l-6-6Z" />
            <path fill="#FFFFFF" d="M7.5 12h9v1.2h-9V12Zm0 2.4h9v1.2h-9v-1.2Zm0 2.4h6v1.2h-6V16.8Z" />
        </Wrapper>
    ),
};

export default function BrandLogo({ providerId, className = 'size-4' }: Props) {
    const render = ICONS[providerId];
    if (!render) {
        return <Globe aria-hidden className={className} />;
    }
    return render(className);
}

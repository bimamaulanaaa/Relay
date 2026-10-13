'use client';

import { useEffect, useRef, useState } from 'react';
import { User } from 'lucide-react';
import { cn } from '@/lib/utils';

const SIZE = {
    24: 'size-6 text-xs',
    32: 'size-8 text-xs',
    40: 'size-10 text-sm',
    64: 'size-16 text-lg',
} as const;

export interface AvatarProps {
    /** Contact or user name. Used for the initials fallback. */
    name?: string | null;
    /** Photo URL. WhatsApp photo links expire, so a failed load falls back to initials. */
    src?: string | null;
    /** 24 (dense lists), 32 (pickers), 40 (conversation list, default), 64 (contact panel). */
    size?: keyof typeof SIZE;
    className?: string;
}

// RegExp() rather than a literal: the TS target (ES2017) rejects \p{…} in literals.
const LETTER = new RegExp('\\p{L}', 'u');

function initials(name: string | null | undefined) {
    if (!name) return '';
    const words = name.trim().split(/\s+/).filter(w => LETTER.test(w));
    return words
        .slice(0, 2)
        .map(w => (w.match(LETTER)?.[0] ?? '').toLocaleUpperCase())
        .join('');
}

/**
 * Round photo or initials on a neutral background (never a brand tint).
 * Decorative: the name is always written next to it, so it has no alt text.
 */
export function Avatar({ name, src, size = 40, className }: AvatarProps) {
    const [failedSrc, setFailedSrc] = useState<string | null>(null);
    const imgRef = useRef<HTMLImageElement>(null);
    const showImage = !!src && failedSrc !== src;
    const letters = initials(name);

    // A server-rendered <img> can fail before React hydrates and attaches
    // onError, so check once after mount as well.
    useEffect(() => {
        const img = imgRef.current;
        if (src && img && img.complete && img.naturalWidth === 0) setFailedSrc(src);
    }, [src]);

    return (
        <span
            aria-hidden
            className={cn(
                'relative inline-flex shrink-0 select-none items-center justify-center overflow-hidden rounded-full bg-surface-sunken font-medium text-ink-muted',
                SIZE[size],
                className,
            )}
        >
            {showImage ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img ref={imgRef} src={src} alt="" className="size-full object-cover" onError={() => setFailedSrc(src)} />
            ) : letters ? (
                letters
            ) : (
                <User className="size-1/2" />
            )}
        </span>
    );
}

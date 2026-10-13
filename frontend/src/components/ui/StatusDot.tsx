import type { ReactNode } from 'react';
import { cn } from '@/lib/utils';
import type { Tone } from './Badge';

const DOT: Record<Tone, string> = {
    neutral: 'bg-ink-faint',
    primary: 'bg-primary',
    success: 'bg-success',
    warning: 'bg-warning',
    danger: 'bg-danger',
};

export interface StatusDotProps {
    tone?: Tone;
    /** Text that states the status. The dot alone carries no meaning for screen readers or colour-blind users. */
    label?: ReactNode;
    className?: string;
}

/**
 * 8px dot, optionally followed by its label (14px, ink-muted). Static: no
 * pulse. Show "Terhubung" only when the live check says connected.
 */
export function StatusDot({ tone = 'neutral', label, className }: StatusDotProps) {
    const dot = <span aria-hidden className={cn('inline-block size-2 shrink-0 rounded-full', DOT[tone], !label && className)} />;
    if (!label) return dot;
    return (
        <span className={cn('inline-flex items-center gap-1.5 text-sm text-ink-muted', className)}>
            {dot}
            {label}
        </span>
    );
}

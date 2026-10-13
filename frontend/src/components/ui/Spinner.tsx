import { Loader2 } from 'lucide-react';
import { cn } from '@/lib/utils';

export interface SpinnerProps {
    size?: 'sm' | 'md';
    /**
     * Visible text next to the spinner, also announced to screen readers
     * (e.g. tc('status.loading')). Without it the spinner is decorative.
     * Put it on the element that is busy, e.g. aria-busy on a Button.
     */
    label?: string;
    className?: string;
}

const SIZE = { sm: 'size-4', md: 'size-5' } as const;

export function Spinner({ size = 'sm', label, className }: SpinnerProps) {
    const icon = <Loader2 aria-hidden className={cn('shrink-0 animate-spin', SIZE[size], !label && className)} />;
    if (!label) return icon;
    return (
        <span role="status" className={cn('inline-flex items-center gap-2 text-sm text-ink-soft', className)}>
            {icon}
            {label}
        </span>
    );
}

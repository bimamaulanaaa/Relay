import type { ComponentPropsWithRef, ReactNode } from 'react';
import { cn } from '@/lib/utils';

export type Tone = 'neutral' | 'primary' | 'success' | 'warning' | 'danger';

const TONE: Record<Tone, string> = {
    neutral: 'bg-surface-sunken text-ink-muted',
    primary: 'bg-primary-subtle text-brand',
    success: 'bg-success-subtle text-success',
    warning: 'bg-warning-subtle text-warning',
    danger: 'bg-danger-subtle text-danger',
};

export interface BadgeProps extends ComponentPropsWithRef<'span'> {
    /** Default neutral. Colour follows the real state, e.g. success = connected/active, warning = needs attention. */
    tone?: Tone;
    /** Optional lucide icon, sized to 12px. */
    icon?: ReactNode;
}

/**
 * 20px label for a state or a count, 12/500, radius 4, sentence case.
 * The text is a human label from the dictionary ("Ditangani tim"), never an
 * enum (HUMAN_TAKEOVER).
 */
export function Badge({ tone = 'neutral', icon, className, children, ref, ...rest }: BadgeProps) {
    return (
        <span
            ref={ref}
            className={cn(
                'inline-flex h-5 shrink-0 items-center gap-1 whitespace-nowrap rounded-badge px-1.5 text-xs font-medium tabular-nums [&_svg]:size-3 [&_svg]:shrink-0',
                TONE[tone],
                className,
            )}
            {...rest}
        >
            {icon}
            {children}
        </span>
    );
}

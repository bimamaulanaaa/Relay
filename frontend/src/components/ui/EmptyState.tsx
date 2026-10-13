import type { ReactNode } from 'react';
import { cn } from '@/lib/utils';

export interface EmptyStateProps {
    /** ONE sentence: what this area is for and what to do first. Not "No data". */
    children: ReactNode;
    /** ONE Button (primary if it's the screen's main action, otherwise secondary). */
    action?: ReactNode;
    /** Optional preview of the result, e.g. a ChatBubble with a sample AI reply. */
    example?: ReactNode;
    /** Draws a bordered box. Use it when the empty state sits on the page background, not inside a Card. */
    framed?: boolean;
    align?: 'center' | 'start';
    className?: string;
}

/**
 * Empty list or empty panel. It has no icon prop on purpose: no
 * icon-in-a-tinted-square, no faded illustration.
 */
export function EmptyState({ children, action, example, framed = false, align = 'center', className }: EmptyStateProps) {
    return (
        <div
            className={cn(
                'flex flex-col gap-4 px-5 py-10',
                align === 'center' ? 'items-center text-center' : 'items-start text-left',
                framed && 'rounded-card border bg-surface',
                className,
            )}
        >
            <p className="max-w-prose text-base text-ink-muted">{children}</p>
            {action}
            {example && <div className="w-full max-w-sm text-left">{example}</div>}
        </div>
    );
}

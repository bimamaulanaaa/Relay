import type { MouseEventHandler, ReactNode } from 'react';
import { cn } from '@/lib/utils';
import { focusRingInset } from './styles';

export interface ListRowProps {
    /** Avatar, or a 16px icon in ink-soft. Not an icon in a tinted square. */
    leading?: ReactNode;
    /** 14/500 ink, truncated. */
    title: ReactNode;
    /** 14/400 ink-soft, truncated to one line. */
    description?: ReactNode;
    /** Top-right, 12px ink-soft tabular-nums (a time, a size). */
    meta?: ReactNode;
    /**
     * Right side: a Badge or count, always visible. In a clickable row this
     * must not be interactive. Put row actions in a non-clickable row instead.
     */
    trailing?: ReactNode;
    /** The row is the open item (e.g. the active conversation): primary-subtle background, a 2px primary bar on the left, aria-current. */
    selected?: boolean;
    /** Unread or needs attention: title semibold, description in ink. */
    emphasized?: boolean;
    /** Makes the whole row one button with a hover state. */
    onClick?: MouseEventHandler<HTMLButtonElement>;
    className?: string;
}

/**
 * One row in a list (conversations, contacts, documents): min height 56px,
 * 16px side padding. Put rows in <ul className="divide-y"> with each row in an <li>.
 */
export function ListRow({ leading, title, description, meta, trailing, selected, emphasized, onClick, className }: ListRowProps) {
    const content = (
        <>
            {leading}
            <span className="min-w-0 flex-1">
                <span className="flex items-baseline justify-between gap-3">
                    <span className={cn('truncate text-sm text-ink', emphasized ? 'font-semibold' : 'font-medium')}>{title}</span>
                    {meta && <span className="shrink-0 text-xs tabular-nums text-ink-soft">{meta}</span>}
                </span>
                {description && (
                    <span className={cn('block truncate text-sm', emphasized ? 'text-ink' : 'text-ink-soft')}>{description}</span>
                )}
            </span>
            {trailing && <span className="flex shrink-0 items-center gap-2">{trailing}</span>}
        </>
    );

    // The tint alone is ~1.1:1 against the list, so the selected row also
    // gets a 2px primary bar (pl-3.5 + 2px = the same 16px text inset). It
    // stays visible in forced-colors mode.
    const base = cn(
        'flex min-h-14 w-full items-center gap-3 px-4 py-3 text-left',
        selected
            ? 'border-l-2 border-primary bg-primary-subtle pl-3.5 forced-colors:border-[color:Highlight]'
            : onClick && 'hover:bg-surface-muted',
        className,
    );

    if (onClick) {
        return (
            <button
                type="button"
                onClick={onClick}
                aria-current={selected ? 'true' : undefined}
                className={cn(base, 'transition-colors', focusRingInset)}
            >
                {content}
            </button>
        );
    }
    return (
        <div aria-current={selected ? 'true' : undefined} className={base}>
            {content}
        </div>
    );
}

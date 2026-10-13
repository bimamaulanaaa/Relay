import type { ReactNode } from 'react';
import { cn } from '@/lib/utils';

export interface PanelHeaderProps {
    /** 16/24 semibold, truncated. */
    title: ReactNode;
    /** One muted line under the title (channel name, phone number). */
    subtitle?: ReactNode;
    /** Left of the title, e.g. an Avatar. */
    leading?: ReactNode;
    /** IconButtons on the right. */
    actions?: ReactNode;
    /** Heading level of the title. Default h2. */
    as?: 'h1' | 'h2' | 'h3';
    className?: string;
}

/**
 * The 56px bar at the top of a pane: sidebar brand row, inbox list, chat
 * thread, contact panel. Bottom border, no blur, never sticky over scrolling
 * content.
 */
export function PanelHeader({ title, subtitle, leading, actions, as: Heading = 'h2', className }: PanelHeaderProps) {
    return (
        <div className={cn('flex h-14 shrink-0 items-center gap-3 border-b bg-surface px-4', className)}>
            {leading}
            <div className="min-w-0 flex-1">
                <Heading className="truncate text-base font-semibold text-ink">{title}</Heading>
                {subtitle && <p className="truncate text-xs text-ink-soft">{subtitle}</p>}
            </div>
            {actions && <div className="flex shrink-0 items-center gap-1">{actions}</div>}
        </div>
    );
}

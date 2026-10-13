import type { ReactNode } from 'react';
import { cn } from '@/lib/utils';

export interface PageHeaderProps {
    /** The page's h1, 22/30 semibold. Same words as the sidebar item (useT('nav')). */
    title: ReactNode;
    /** One sentence that says what the page is for. */
    description?: ReactNode;
    /** Right-aligned on desktop, below the text on phones. At most one primary Button. */
    actions?: ReactNode;
    /** Above the title, e.g. <Button variant="ghost" size="sm" leadingIcon={<ArrowLeft />}>{tc('actions.back')}</Button>. */
    back?: ReactNode;
    className?: string;
}

/** Top of a content page (agents, channels, dashboard, settings, billing). */
export function PageHeader({ title, description, actions, back, className }: PageHeaderProps) {
    return (
        <header className={cn('mb-6', className)}>
            {back && <div className="-ml-3 mb-2">{back}</div>}
            <div className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
                <div className="min-w-0">
                    <h1 className="text-xl font-semibold text-ink">{title}</h1>
                    {description && <p className="mt-1 max-w-prose text-sm text-ink-soft">{description}</p>}
                </div>
                {actions && <div className="flex shrink-0 flex-wrap items-center gap-2">{actions}</div>}
            </div>
        </header>
    );
}

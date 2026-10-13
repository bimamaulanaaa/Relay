import type { ComponentPropsWithRef, ReactNode } from 'react';
import { AlertCircle, AlertTriangle, CheckCircle2, Info } from 'lucide-react';
import { cn } from '@/lib/utils';
import type { Tone } from './Badge';

export type NoticeTone = Exclude<Tone, 'primary'> | 'info';

const STYLE: Record<NoticeTone, { box: string; icon: string; Icon: typeof Info }> = {
    neutral: { box: 'border-surface-border bg-surface-muted', icon: 'text-ink-soft', Icon: Info },
    info: { box: 'border-primary/25 bg-primary-subtle', icon: 'text-brand', Icon: Info },
    success: { box: 'border-success/25 bg-success-subtle', icon: 'text-success', Icon: CheckCircle2 },
    warning: { box: 'border-warning/25 bg-warning-subtle', icon: 'text-warning', Icon: AlertTriangle },
    danger: { box: 'border-danger/25 bg-danger-subtle', icon: 'text-danger', Icon: AlertCircle },
};

export interface NoticeProps extends Omit<ComponentPropsWithRef<'div'>, 'title'> {
    /**
     * neutral = reassurance and plain facts ("what Relay stores"),
     * info = a helpful tip, success = something finished,
     * warning = a real risk the user should weigh, danger = an error or irreversible area.
     */
    tone?: NoticeTone;
    title?: ReactNode;
    /** One button or link under the text (size sm). */
    action?: ReactNode;
}

/**
 * Inline message box: icon, optional title, body in ink, radius 10. For an
 * error that appears after submit, pass role="alert".
 */
export function Notice({ tone = 'neutral', title, action, className, children, ref, ...rest }: NoticeProps) {
    const { box, icon, Icon } = STYLE[tone];
    return (
        <div ref={ref} className={cn('flex gap-3 rounded-card border p-4 text-sm text-ink', box, className)} {...rest}>
            <Icon aria-hidden className={cn('mt-0.5 size-4 shrink-0', icon)} />
            <div className="min-w-0 flex-1 space-y-1">
                {title && <p className="font-semibold">{title}</p>}
                {children && <div className="[&_a]:font-medium [&_a]:underline [&_a]:underline-offset-2">{children}</div>}
                {action && <div className="pt-2">{action}</div>}
            </div>
        </div>
    );
}

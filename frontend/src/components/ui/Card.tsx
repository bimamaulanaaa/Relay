import type { ComponentPropsWithRef, ReactNode } from 'react';
import { cn } from '@/lib/utils';
import { cardClasses } from './styles';

// Server-safe (no hooks), so legal and marketing pages can use it too.

export type CardProps = ComponentPropsWithRef<'div'>;

/** Bordered surface, radius 10, no shadow, no padding of its own. Put CardHeader/CardBody inside. */
export function Card({ className, ref, ...rest }: CardProps) {
    return <div ref={ref} className={cn(cardClasses(), className)} {...rest} />;
}

export interface CardHeaderProps extends Omit<ComponentPropsWithRef<'div'>, 'title'> {
    /** 18/26 semibold. */
    title: ReactNode;
    /** One muted sentence under the title. */
    description?: ReactNode;
    /** Buttons on the right (secondary/ghost, size sm). */
    actions?: ReactNode;
    /** Heading level. Default h2. Use h3 inside a page section that already has an h2. */
    as?: 'h2' | 'h3';
}

export function CardHeader({ title, description, actions, as: Heading = 'h2', className, ref, ...rest }: CardHeaderProps) {
    return (
        <div ref={ref} className={cn('flex items-start justify-between gap-4 px-5 pt-5', className)} {...rest}>
            <div className="min-w-0">
                <Heading className="text-lg font-semibold text-ink">{title}</Heading>
                {description && <p className="mt-1 text-sm text-ink-soft">{description}</p>}
            </div>
            {actions && <div className="flex shrink-0 items-center gap-2">{actions}</div>}
        </div>
    );
}

/** 20px padding. Stack contents with space-y-4 (fields) or space-y-3 (rows). */
export function CardBody({ className, ref, ...rest }: ComponentPropsWithRef<'div'>) {
    return <div ref={ref} className={cn('p-5', className)} {...rest} />;
}

/** Actions row under a divider, right-aligned. Primary action last. */
export function CardFooter({ className, ref, ...rest }: ComponentPropsWithRef<'div'>) {
    return (
        <div
            ref={ref}
            className={cn('flex flex-col-reverse gap-2 border-t px-5 py-4 sm:flex-row sm:items-center sm:justify-end', className)}
            {...rest}
        />
    );
}

export interface CardButtonProps extends ComponentPropsWithRef<'button'> {
    /** For a choice among cards (template picker): primary border and tint, aria-pressed. */
    selected?: boolean;
}

/**
 * A whole card that is ONE click target, the only kind of card with a hover
 * state. It can't contain other buttons or links. If the card needs its own
 * actions, use Card with a Button inside.
 */
export function CardButton({ selected, className, type = 'button', ref, ...rest }: CardButtonProps) {
    return (
        <button
            ref={ref}
            type={type}
            aria-pressed={selected}
            className={cn(cardClasses({ interactive: true, selected: !!selected }), 'flex flex-col items-start p-5', className)}
            {...rest}
        />
    );
}

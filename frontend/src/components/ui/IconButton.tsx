'use client';

import type { ComponentPropsWithRef, ReactNode } from 'react';
import { cn } from '@/lib/utils';
import { buttonClasses, type ButtonSize, type ButtonVariant } from './styles';
import { Spinner } from './Spinner';

export interface IconButtonProps extends Omit<ComponentPropsWithRef<'button'>, 'children' | 'aria-label'> {
    /** Required: an icon has no text, so this is the button's name (translated). Also shown as the tooltip. */
    'aria-label': string;
    /** A lucide icon element, sized to 16px automatically. */
    icon: ReactNode;
    /** Default `ghost`. */
    variant?: ButtonVariant;
    size?: ButtonSize;
    /** For toggle buttons (e.g. show/hide a side panel): sets aria-pressed and the active look. */
    pressed?: boolean;
    loading?: boolean;
}

export function IconButton({
    'aria-label': label,
    icon,
    variant = 'ghost',
    size = 'md',
    pressed,
    loading = false,
    title,
    type = 'button',
    className,
    onClick,
    ref,
    ...rest
}: IconButtonProps) {
    return (
        <button
            ref={ref}
            type={type}
            aria-label={label}
            title={title ?? label}
            aria-pressed={pressed}
            aria-disabled={loading || undefined}
            aria-busy={loading || undefined}
            onClick={e => {
                if (loading) { e.preventDefault(); return; }
                onClick?.(e);
            }}
            className={cn(buttonClasses({ variant, size, iconOnly: true, pressed: !!pressed }), className)}
            {...rest}
        >
            {loading ? <Spinner /> : icon}
        </button>
    );
}

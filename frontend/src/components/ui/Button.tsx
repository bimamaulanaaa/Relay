'use client';

import type { ComponentPropsWithRef, MouseEvent, ReactNode } from 'react';
import { cn } from '@/lib/utils';
import { buttonClasses, type ButtonSize, type ButtonVariant } from './styles';
import { Spinner } from './Spinner';

export interface ButtonProps extends ComponentPropsWithRef<'button'> {
    /** Default `secondary`. Use `primary` once per screen, for the main action. */
    variant?: ButtonVariant;
    /** `md` (default): 36px, 44px on phones. `sm`: 32px, for dense rows and cards. */
    size?: ButtonSize;
    /** Shows a spinner in place of the leading icon and blocks clicks, keeping focus. */
    loading?: boolean;
    /** A lucide icon element. It is sized to 16px automatically. */
    leadingIcon?: ReactNode;
    trailingIcon?: ReactNode;
    fullWidth?: boolean;
}

// React 19: `ref` is an ordinary prop, so no forwardRef is needed.
export function Button({
    variant = 'secondary',
    size = 'md',
    loading = false,
    leadingIcon,
    trailingIcon,
    fullWidth = false,
    type = 'button',
    className,
    children,
    onClick,
    ref,
    ...rest
}: ButtonProps) {
    // While loading the button stays focusable (aria-disabled, not disabled)
    // so keyboard users don't lose their place. Cancelling the click also
    // cancels implicit form submission.
    const handleClick = (e: MouseEvent<HTMLButtonElement>) => {
        if (loading) {
            e.preventDefault();
            return;
        }
        onClick?.(e);
    };

    return (
        <button
            ref={ref}
            type={type}
            aria-disabled={loading || undefined}
            aria-busy={loading || undefined}
            onClick={handleClick}
            className={cn(buttonClasses({ variant, size, fullWidth }), className)}
            {...rest}
        >
            {loading ? <Spinner /> : leadingIcon}
            {children}
            {trailingIcon}
        </button>
    );
}

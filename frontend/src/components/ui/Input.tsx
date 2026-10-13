'use client';

import type { ComponentPropsWithRef, ReactNode } from 'react';
import { cn } from '@/lib/utils';
import { useFieldControl } from './Field';
import { inputClasses, inputGroupClasses, type ControlSize } from './styles';

export interface InputProps extends Omit<ComponentPropsWithRef<'input'>, 'size'> {
    /** `md` (default): 40px, for forms. `sm`: 36px, for toolbars and filters next to a md Button. Both are 44px on phones. */
    size?: ControlSize;
    /** Marks the field invalid (red border, aria-invalid). Inside a Field, its `error` does this. */
    invalid?: boolean;
    /** Icon inside the field on the left, e.g. <Search />. Decorative: the field still needs a label. */
    leadingIcon?: ReactNode;
    /**
     * Short fixed text before the value that the user doesn't type, e.g. "+"
     * before a phone number or "https://". Not read by screen readers, so say
     * it in the Field hint when it matters ("Tanpa +, mis. 6281234567890").
     */
    prefixText?: string;
}

/** Single-line text input. Wrap it in <Field> for the label, or give it an aria-label. */
export function Input({
    size = 'md',
    invalid,
    leadingIcon,
    prefixText,
    className,
    id,
    required,
    disabled,
    'aria-describedby': describedBy,
    'aria-invalid': ariaInvalid,
    ref,
    ...rest
}: InputProps) {
    const a11y = useFieldControl({ id, required, disabled, invalid, 'aria-describedby': describedBy, 'aria-invalid': ariaInvalid });
    if (prefixText) {
        return (
            <div className={cn(inputGroupClasses({ size }), rest.readOnly && 'bg-surface-muted', className)}>
                <span aria-hidden className="shrink-0 select-none pl-3 text-ink-soft">
                    {prefixText}
                </span>
                <input
                    ref={ref}
                    {...a11y}
                    className="h-full min-w-0 flex-1 rounded-control bg-transparent pl-1 pr-3 outline-none placeholder:text-ink-faint disabled:cursor-not-allowed"
                    {...rest}
                />
            </div>
        );
    }
    const input = (
        <input
            ref={ref}
            {...a11y}
            className={cn(inputClasses({ size }), leadingIcon && 'pl-9', rest.readOnly && 'bg-surface-muted', !leadingIcon && className)}
            {...rest}
        />
    );
    if (!leadingIcon) return input;
    return (
        <div className={cn('relative', className)}>
            <span
                aria-hidden
                className="pointer-events-none absolute inset-y-0 left-3 flex items-center text-ink-faint [&_svg]:size-4"
            >
                {leadingIcon}
            </span>
            {input}
        </div>
    );
}

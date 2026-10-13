'use client';

import type { ComponentPropsWithRef } from 'react';
import { ChevronDown } from 'lucide-react';
import { cn } from '@/lib/utils';
import { useFieldControl } from './Field';
import { selectClasses, type ControlSize } from './styles';

export interface SelectProps extends Omit<ComponentPropsWithRef<'select'>, 'size'> {
    size?: ControlSize;
    invalid?: boolean;
}

/**
 * Native <select> (keyboard, mobile pickers and <optgroup> come for free).
 * Pass <option>/<optgroup> children. Option labels are translated, values are not.
 */
export function Select({
    size = 'md',
    invalid,
    className,
    id,
    required,
    disabled,
    children,
    'aria-describedby': describedBy,
    'aria-invalid': ariaInvalid,
    ref,
    ...rest
}: SelectProps) {
    const a11y = useFieldControl({ id, required, disabled, invalid, 'aria-describedby': describedBy, 'aria-invalid': ariaInvalid });
    return (
        <div className={cn('relative', className)}>
            <select ref={ref} {...a11y} className={selectClasses({ size })} {...rest}>
                {children}
            </select>
            <ChevronDown
                aria-hidden
                className="pointer-events-none absolute right-3 top-1/2 size-4 -translate-y-1/2 text-ink-soft"
            />
        </div>
    );
}

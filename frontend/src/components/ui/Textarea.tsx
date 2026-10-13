'use client';

import type { ComponentPropsWithRef } from 'react';
import { cn } from '@/lib/utils';
import { useFieldControl } from './Field';
import { textareaClasses } from './styles';

export interface TextareaProps extends ComponentPropsWithRef<'textarea'> {
    invalid?: boolean;
}

/**
 * Multi-line text input, at least 96px tall, user-resizable vertically. For
 * long instructions use ExpandableTextarea (it renders this look and works
 * inside a Field). For a chat composer use ChatComposer, not this.
 */
export function Textarea({
    invalid,
    className,
    id,
    required,
    disabled,
    rows = 4,
    'aria-describedby': describedBy,
    'aria-invalid': ariaInvalid,
    ref,
    ...rest
}: TextareaProps) {
    const a11y = useFieldControl({ id, required, disabled, invalid, 'aria-describedby': describedBy, 'aria-invalid': ariaInvalid });
    return <textarea ref={ref} rows={rows} {...a11y} className={cn(textareaClasses(), className)} {...rest} />;
}

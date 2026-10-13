'use client';

import { useEffect, useId, useRef, type ComponentPropsWithRef, type ReactNode, type Ref } from 'react';
import { Check, Minus } from 'lucide-react';
import { cn } from '@/lib/utils';
import { focusRing } from './styles';

type CheckboxBaseProps = Omit<ComponentPropsWithRef<'input'>, 'type' | 'size' | 'aria-label' | 'aria-labelledby'> & {
    /** "Some selected" state for a select-all box. */
    indeterminate?: boolean;
};

/**
 * A checkbox needs a name: a visible `label` (usual; the whole row, box +
 * label + description, is the click target), or `aria-label` /
 * `aria-labelledby` for a bare box whose name is written elsewhere.
 */
export type CheckboxProps = CheckboxBaseProps &
    (
        | { label: ReactNode; description?: ReactNode; 'aria-label'?: undefined; 'aria-labelledby'?: undefined }
        | { label?: undefined; description?: undefined; 'aria-label': string; 'aria-labelledby'?: undefined }
        | { label?: undefined; description?: undefined; 'aria-label'?: undefined; 'aria-labelledby': string }
    );

function assignRef<T>(ref: Ref<T> | undefined, value: T | null) {
    if (typeof ref === 'function') ref(value);
    else if (ref) (ref as { current: T | null }).current = value;
}

/**
 * Native checkbox, restyled. Disabled boxes keep showing their state: a
 * checked or indeterminate disabled box is filled ink-faint with a white mark
 * (3.4:1 light, 4.4:1 dark), an unchecked one is an empty sunken box.
 */
export function Checkbox({
    label,
    description,
    indeterminate = false,
    className,
    id,
    disabled,
    ref,
    'aria-label': ariaLabel,
    'aria-labelledby': ariaLabelledBy,
    ...rest
}: CheckboxProps) {
    const inner = useRef<HTMLInputElement | null>(null);
    const auto = useId();
    const inputId = id ?? `cb-${auto}`;
    const labelId = label ? `${inputId}-label` : undefined;
    const descId = description ? `${inputId}-desc` : undefined;

    useEffect(() => {
        if (inner.current) inner.current.indeterminate = indeterminate;
    }, [indeterminate]);

    const box = (
        <span className="relative mt-0.5 flex size-4 shrink-0 items-center justify-center">
            <input
                ref={el => { inner.current = el; assignRef(ref, el); }}
                id={inputId}
                type="checkbox"
                disabled={disabled}
                aria-label={ariaLabel}
                aria-labelledby={labelId ?? ariaLabelledBy}
                aria-describedby={descId}
                className={cn(
                    'peer size-4 cursor-pointer appearance-none rounded-badge border border-strong bg-surface transition-colors',
                    'checked:border-primary checked:bg-primary indeterminate:border-primary indeterminate:bg-primary',
                    // Stacked variants sort after single ones, so these win over checked:/indeterminate:.
                    'disabled:cursor-not-allowed disabled:border-surface-border disabled:bg-surface-sunken',
                    'disabled:checked:border-ink-faint disabled:checked:bg-ink-faint',
                    'disabled:indeterminate:border-ink-faint disabled:indeterminate:bg-ink-faint',
                    // Forced colors: the native look is replaced, so draw the state with system colours.
                    'forced-colors:forced-color-adjust-none forced-colors:border-[color:ButtonText] forced-colors:bg-[color:Canvas]',
                    'forced-colors:checked:bg-[color:Highlight] forced-colors:indeterminate:bg-[color:Highlight]',
                    'forced-colors:disabled:border-[color:GrayText] forced-colors:disabled:checked:bg-[color:GrayText]',
                    focusRing,
                )}
                {...rest}
            />
            <Check
                aria-hidden
                strokeWidth={3}
                className="pointer-events-none absolute size-3 text-on-primary opacity-0 peer-checked:opacity-100 peer-indeterminate:opacity-0 forced-colors:text-[color:HighlightText]"
            />
            <Minus
                aria-hidden
                strokeWidth={3}
                className="pointer-events-none absolute size-3 text-on-primary opacity-0 peer-indeterminate:opacity-100 forced-colors:text-[color:HighlightText]"
            />
        </span>
    );

    if (!label) {
        // A bare box: the <label> around it is a 24px (44px on phones) hit
        // area, pulled back with negative margins so the layout still sees 16px.
        return (
            <label
                className={cn(
                    'inline-flex size-11 shrink-0 items-center justify-center -m-3.5 sm:-m-1 sm:size-6 [&>span]:mt-0',
                    disabled ? 'cursor-not-allowed' : 'cursor-pointer',
                    className,
                )}
            >
                {box}
            </label>
        );
    }

    // The whole row is the <label>, so the gap and the description are
    // clickable. aria-labelledby keeps the description out of the name.
    return (
        <label className={cn('flex items-start gap-3', disabled ? 'cursor-not-allowed' : 'cursor-pointer', className)}>
            {box}
            <span className="min-w-0">
                <span id={labelId} className={cn('block text-sm', disabled ? 'text-ink-soft' : 'text-ink')}>
                    {label}
                </span>
                {description && (
                    <span id={descId} className="block text-sm text-ink-soft">
                        {description}
                    </span>
                )}
            </span>
        </label>
    );
}

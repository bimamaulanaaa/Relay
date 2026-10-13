'use client';

import { useId, type ComponentPropsWithRef, type ReactNode } from 'react';
import { cn } from '@/lib/utils';
import { focusRing } from './styles';

type SwitchBaseProps = Omit<
    ComponentPropsWithRef<'button'>,
    'onChange' | 'value' | 'children' | 'aria-label' | 'aria-labelledby'
> & {
    checked: boolean;
    onCheckedChange: (next: boolean) => void;
};

/**
 * A switch needs a name. Either a visible `label` (the usual case: the row
 * becomes label + description on the left, switch on the right, and the
 * whole row is the click target), or `aria-label` / `aria-labelledby` when
 * the name is already written elsewhere (a table row, a card title).
 */
export type SwitchProps = SwitchBaseProps &
    (
        | { label: ReactNode; description?: ReactNode; 'aria-label'?: undefined; 'aria-labelledby'?: undefined }
        | { label?: undefined; description?: undefined; 'aria-label': string; 'aria-labelledby'?: undefined }
        | { label?: undefined; description?: undefined; 'aria-label'?: undefined; 'aria-labelledby': string }
    );

/**
 * On/off setting that applies immediately (role="switch"). If the change needs
 * a Save button, use Checkbox instead. "On" is primary blue. The meaning of
 * the state goes in the label and description, never in a red/green colour.
 *
 * Disabled keeps showing the state (read-only settings like "Mode uji" before
 * a number is connected): on = brand knob on the right of a tinted track,
 * off = grey (ink-soft) knob on the left of a sunken track. No bright white
 * knob, and the knob is >= 3:1 against its track in both states.
 */
export function Switch({
    checked,
    onCheckedChange,
    label,
    description,
    disabled,
    className,
    id,
    onClick,
    ref,
    'aria-label': ariaLabel,
    'aria-labelledby': ariaLabelledBy,
    ...rest
}: SwitchProps) {
    const auto = useId();
    const switchId = id ?? `sw-${auto}`;
    const labelId = label ? `${switchId}-label` : undefined;
    const descId = description ? `${switchId}-desc` : undefined;

    const control = (
        <button
            ref={ref}
            id={switchId}
            type="button"
            role="switch"
            aria-checked={checked}
            aria-label={ariaLabel}
            aria-labelledby={labelId ?? ariaLabelledBy}
            aria-describedby={descId}
            disabled={disabled}
            onClick={e => {
                onClick?.(e);
                if (!e.defaultPrevented) onCheckedChange(!checked);
            }}
            className={cn(
                // 44x24. The 2px transparent border is the inset for the
                // knob, and it becomes visible in forced-colors mode.
                'relative inline-flex h-6 w-11 shrink-0 items-center rounded-full border-2 transition-colors',
                // 44px tall touch target on phones without changing the look.
                "before:absolute before:-inset-x-0.5 before:-inset-y-3 before:content-[''] sm:before:hidden",
                disabled
                    ? cn('cursor-not-allowed border-surface-border', checked ? 'bg-primary-subtle' : 'bg-surface-sunken')
                    : cn('cursor-pointer border-transparent', checked ? 'bg-primary' : 'bg-ink-faint'),
                'forced-colors:forced-color-adjust-none',
                disabled
                    ? 'forced-colors:border-[color:GrayText] forced-colors:bg-[color:Canvas]'
                    : checked
                      ? 'forced-colors:border-[color:Highlight] forced-colors:bg-[color:Highlight]'
                      : 'forced-colors:border-[color:ButtonText] forced-colors:bg-[color:Canvas]',
                focusRing,
                !label && className,
            )}
            {...rest}
        >
            <span
                aria-hidden
                className={cn(
                    'size-5 rounded-full',
                    checked ? 'translate-x-5' : 'translate-x-0',
                    disabled ? (checked ? 'bg-brand' : 'bg-ink-soft') : 'bg-on-primary',
                    disabled
                        ? 'forced-colors:bg-[color:GrayText]'
                        : checked
                          ? 'forced-colors:bg-[color:HighlightText]'
                          : 'forced-colors:bg-[color:ButtonText]',
                )}
            />
        </button>
    );

    if (!label) return control;

    // The whole row is a <label>, so the gap between text and switch is
    // clickable too. aria-labelledby keeps the description out of the name.
    return (
        <label
            className={cn(
                'flex items-start justify-between gap-4',
                disabled ? 'cursor-not-allowed' : 'cursor-pointer',
                className,
            )}
        >
            <span className="min-w-0">
                <span id={labelId} className={cn('block text-sm font-medium', disabled ? 'text-ink-soft' : 'text-ink')}>
                    {label}
                </span>
                {description && (
                    <span id={descId} className="block text-sm text-ink-soft">
                        {description}
                    </span>
                )}
            </span>
            {control}
        </label>
    );
}

'use client';

import { useRef, type KeyboardEvent, type ReactNode } from 'react';
import { cn } from '@/lib/utils';
import { focusRingInset } from './styles';

export interface SegmentedOption<V extends string> {
    value: V;
    label: ReactNode;
    disabled?: boolean;
}

interface SegmentedControlBaseProps<V extends string> {
    value: V;
    onValueChange: (value: V) => void;
    options: readonly SegmentedOption<V>[];
    size?: 'sm' | 'md';
    className?: string;
}

/** The group needs a name: `aria-label`, or `aria-labelledby` (e.g. the legend id inside <Field group>). */
export type SegmentedControlProps<V extends string> = SegmentedControlBaseProps<V> &
    ({ 'aria-label': string; 'aria-labelledby'?: undefined } | { 'aria-label'?: undefined; 'aria-labelledby': string });

/**
 * Pick one of 2–4 short options that change what the page shows (dashboard
 * period, AI reply language). Radio-group semantics. The selected option
 * uses the "active" treatment: primary-subtle background, brand text, and a
 * 1px primary edge, so the selection doesn't rest on colour alone (the tint
 * is only ~1.1:1 against the surface). Same weight in both states, so
 * nothing shifts when the selection moves.
 */
export function SegmentedControl<V extends string>({
    value,
    onValueChange,
    options,
    'aria-label': ariaLabel,
    'aria-labelledby': ariaLabelledBy,
    size = 'md',
    className,
}: SegmentedControlProps<V>) {
    const refs = useRef<(HTMLButtonElement | null)[]>([]);
    const enabled = options.map((o, i) => (o.disabled ? -1 : i)).filter(i => i >= 0);
    const selectedIndex = options.findIndex(o => o.value === value);
    // The selected option takes the Tab stop; with nothing selected, the first enabled one does.
    const tabStop = selectedIndex >= 0 && !options[selectedIndex].disabled ? selectedIndex : enabled[0];

    const onKeyDown = (e: KeyboardEvent<HTMLButtonElement>, index: number) => {
        const pos = enabled.indexOf(index);
        let next = -1;
        if (e.key === 'ArrowRight' || e.key === 'ArrowDown') next = enabled[(pos + 1) % enabled.length];
        else if (e.key === 'ArrowLeft' || e.key === 'ArrowUp') next = enabled[(pos - 1 + enabled.length) % enabled.length];
        else if (e.key === 'Home') next = enabled[0];
        else if (e.key === 'End') next = enabled[enabled.length - 1];
        if (next === undefined || next < 0) return;
        e.preventDefault();
        refs.current[next]?.focus();
        onValueChange(options[next].value);
    };

    return (
        <div
            role="radiogroup"
            aria-label={ariaLabel}
            aria-labelledby={ariaLabelledBy}
            className={cn('inline-flex flex-wrap gap-0.5 rounded-control border bg-surface p-0.5', className)}
        >
            {options.map((o, i) => {
                const selected = o.value === value;
                return (
                    <button
                        key={o.value}
                        ref={el => { refs.current[i] = el; }}
                        type="button"
                        role="radio"
                        aria-checked={selected}
                        tabIndex={i === tabStop ? 0 : -1}
                        disabled={o.disabled}
                        onClick={() => onValueChange(o.value)}
                        onKeyDown={e => onKeyDown(e, i)}
                        className={cn(
                            'inline-flex shrink-0 items-center justify-center gap-1.5 whitespace-nowrap rounded-badge border px-3 text-sm font-medium transition-colors [&_svg]:size-4',
                            // 44px on phones; 32px (md) / 28px (sm) from sm up.
                            size === 'sm' ? 'h-11 sm:h-7' : 'h-11 sm:h-8',
                            selected
                                ? 'border-primary bg-primary-subtle text-brand forced-colors:border-[color:Highlight]'
                                : 'border-transparent text-ink-soft hover:bg-surface-sunken hover:text-ink',
                            'disabled:cursor-not-allowed disabled:text-ink-faint',
                            focusRingInset,
                        )}
                    >
                        {o.label}
                    </button>
                );
            })}
        </div>
    );
}

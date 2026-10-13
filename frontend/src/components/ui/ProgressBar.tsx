'use client';

import { useId, type ReactNode } from 'react';
import { cn } from '@/lib/utils';

// Fills on the surface-sunken track. `primary` fills with the brand token,
// not bg-primary: dark-mode primary is only 2.78:1 against the track, brand
// is 6.85:1 light / 6.57:1 dark. Every fill here is >= 4.29:1 on the track.
const BAR = {
    primary: 'bg-brand',
    success: 'bg-success',
    warning: 'bg-warning',
    danger: 'bg-danger',
} as const;

export interface ProgressBarProps {
    value: number;
    max?: number;
    /** Visible label above the bar, e.g. "Langkah 3 dari 5: Hubungkan WhatsApp" or "Percakapan bulan ini". */
    label: ReactNode;
    /**
     * Required: the value in words, e.g. "312 dari 500" (formatNumber both).
     * Shown right-aligned and read by screen readers (aria-valuetext), so the
     * bar is never the only way to read the value.
     */
    valueText: string;
    /** Only when the label already states the value ("Langkah 3 dari 5: …"): keeps valueText for screen readers but doesn't repeat it on screen. */
    hideValueText?: boolean;
    /** For usage meters: warning near the limit, danger at the limit. Default primary. */
    tone?: keyof typeof BAR;
    className?: string;
}

/** Onboarding progress and plan usage meters. 8px track, radius 4, no animation. */
export function ProgressBar({ value, max = 100, label, valueText, hideValueText = false, tone = 'primary', className }: ProgressBarProps) {
    const labelId = useId();
    const pct = max > 0 ? Math.min(100, Math.max(0, (value / max) * 100)) : 0;
    return (
        <div className={className}>
            <div className="mb-1.5 flex items-baseline justify-between gap-3 text-sm">
                <span id={labelId} className="font-medium text-ink">
                    {label}
                </span>
                {!hideValueText && <span className="shrink-0 tabular-nums text-ink-soft">{valueText}</span>}
            </div>
            <div
                role="progressbar"
                aria-labelledby={labelId}
                aria-valuemin={0}
                aria-valuemax={max}
                aria-valuenow={value}
                aria-valuetext={valueText}
                className="h-2 overflow-hidden rounded-badge bg-surface-sunken forced-colors:border forced-colors:border-[color:CanvasText]"
            >
                <div
                    className={cn('h-full rounded-badge forced-colors:bg-[color:Highlight] forced-colors:forced-color-adjust-none', BAR[tone])}
                    style={{ width: `${pct}%` }}
                />
            </div>
        </div>
    );
}

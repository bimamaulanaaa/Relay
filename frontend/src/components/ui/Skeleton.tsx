import { cn } from '@/lib/utils';

export interface SkeletonProps {
    /** line: one 16px text line (set the width). block: any box (set w/h). circle: avatar placeholder (set size). */
    shape?: 'line' | 'block' | 'circle';
    /** Dimensions only, e.g. "w-40" or "size-10". */
    className?: string;
}

/**
 * Placeholder while the FIRST load is in flight. Mirror the real layout
 * (rows of Avatar + two lines). Don't flash it on refetch: keep the old data
 * on screen. The wrapper that holds skeletons gets aria-busy="true".
 */
export function Skeleton({ shape = 'line', className }: SkeletonProps) {
    return (
        <span
            aria-hidden
            className={cn(
                'block animate-pulse bg-surface-sunken',
                shape === 'line' && 'h-4 rounded-badge',
                shape === 'block' && 'rounded-card',
                shape === 'circle' && 'rounded-full',
                className,
            )}
        />
    );
}

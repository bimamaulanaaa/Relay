import { cn } from '@/lib/utils';

// Relay's mark: the relay component (approved candidate A). The geometry is
// copied verbatim from the approved component-mark.svg on a 64-unit grid with
// a 4-unit module. Don't edit the paths. Only the colour is themed: the mark
// is currentColor, so it follows the `primary` token in light and dark mode.
// Favicons are generated from the same paths (app/icon.svg, apple-icon.png,
// favicon.ico).

function MarkPaths() {
    return (
        <>
            <path
                fillRule="evenodd"
                d="M24 4H40A8 8 0 0 1 48 12V24H16V12A8 8 0 0 1 24 4ZM32 8A4 4 0 1 0 32 16A4 4 0 1 0 32 8Z"
            />
            <rect x="8" y="28" width="48" height="12" rx="4" />
            <path d="M16 44H48V48A4 4 0 0 1 44 52H20A4 4 0 0 1 16 48Z" />
            <path d="M24 52H28V58A2 2 0 0 1 24 58ZM36 52H40V58A2 2 0 0 1 36 58Z" />
        </>
    );
}

const MARK_TONE = {
    primary: 'text-primary',
    /** White on a primary tile (app-icon style). */
    'on-primary': 'text-on-primary',
    /** Inherit the surrounding text colour. */
    current: '',
} as const;

export interface LogoProps {
    /** mark: the symbol alone (sidebar rail, small spaces). lockup: mark + "Relay" wordmark. */
    variant?: 'mark' | 'lockup';
    /** Height in px. The mark is square. The lockup's width follows from its height. Default 32. */
    size?: number;
    /** Accessible name. Default "Relay". Ignored when `decorative`. */
    label?: string;
    /** Hide from screen readers when "Relay" is already written next to it, or the link around it has its own name. */
    decorative?: boolean;
    tone?: keyof typeof MARK_TONE;
    className?: string;
}

/**
 * Inline SVG. No <img>, no white box, no crop or scale hack.
 *
 *   <Logo variant="lockup" size={28} />          // marketing header, auth card
 *   <Logo size={32} />                           // sidebar collapsed rail
 *   <Link href="/" aria-label="Relay"><Logo variant="lockup" decorative /></Link>
 */
export function Logo({ variant = 'mark', size = 32, label = 'Relay', decorative = false, tone = 'primary', className }: LogoProps) {
    const a11y = decorative ? { 'aria-hidden': true as const } : { role: 'img' as const, 'aria-label': label };

    const mark = (
        <svg
            viewBox="0 0 64 64"
            width={size}
            height={size}
            fill="currentColor"
            focusable="false"
            className={cn('shrink-0', MARK_TONE[tone], variant === 'mark' && className)}
            {...(variant === 'mark' ? a11y : { 'aria-hidden': true })}
        >
            <MarkPaths />
        </svg>
    );

    if (variant === 'mark') return mark;

    // Proportions of the approved lockup (184x64 artboard): the wordmark
    // starts 4 units right of the mark's 64-unit box, is set at 42/64 of the
    // height in Plus Jakarta Sans 600 with -0.8/42 tracking, and is ink.
    // Centred in the flex row its baseline lands at 49/64; `top` lifts it to
    // the artboard's 47/64 (measured in the browser).
    return (
        <span className={cn('inline-flex shrink-0 items-center', className)} style={{ height: size }} {...a11y}>
            {mark}
            <span
                aria-hidden
                className="relative font-semibold leading-none text-ink"
                style={{
                    fontSize: size * (42 / 64),
                    marginLeft: size * (4 / 64),
                    top: size * (-2 / 64),
                    letterSpacing: '-0.019em',
                }}
            >
                Relay
            </span>
        </span>
    );
}

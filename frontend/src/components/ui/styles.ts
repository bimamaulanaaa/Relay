import { cn } from '@/lib/utils';

// Class recipes shared by the primitives. They are plain functions with no
// 'use client', so server components (homepage, legal pages) can style a
// <Link> or <a> as a button or card.
//
//   <Link href="/register" className={buttonClasses({ variant: 'primary' })}>Daftar</Link>
//
// `cn` is clsx without tailwind-merge: a class you append does NOT replace a
// conflicting one from the recipe. Append layout classes only (margin, width,
// flex/grid placement), never colour, padding, height, radius or font.

/** Focus outline for any custom interactive element. Same as the `focus-ring` CSS class. */
export const focusRing =
    'focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus';

/** Inset focus outline for items inside a scroll container (list rows, tabs), where an outer outline is clipped. */
export const focusRingInset =
    'focus-visible:outline focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-focus';

// ── Buttons ─────────────────────────────────────────────────────────────────

export type ButtonVariant = 'primary' | 'secondary' | 'ghost' | 'danger';
export type ButtonSize = 'sm' | 'md';

const BUTTON_BASE =
    'inline-flex shrink-0 select-none items-center justify-center gap-2 whitespace-nowrap rounded-control border ' +
    'text-sm font-semibold transition-colors [&_svg]:size-4 [&_svg]:shrink-0 aria-busy:cursor-progress';

const BUTTON_VARIANT: Record<ButtonVariant, string> = {
    primary: 'border-transparent bg-primary text-on-primary hover:bg-primary-hover',
    secondary: 'border-surface-border bg-surface text-ink hover:bg-surface-muted',
    ghost: 'border-transparent bg-transparent text-ink-muted hover:bg-surface-sunken hover:text-ink',
    danger: 'border-transparent bg-danger-solid text-on-danger hover:bg-danger-solid-hover',
};

// The disabled look, twice: as `disabled:` variants (for <button>) and as
// plain classes (for elements that can't be :disabled, like FileButton's
// <label>). Every class is written out in full because Tailwind only
// generates classes it finds literally in the source.
const BUTTON_DISABLED_VARIANT: Record<ButtonVariant, string> = {
    primary: 'disabled:cursor-not-allowed disabled:border-transparent disabled:bg-surface-sunken disabled:text-ink-faint',
    secondary: 'disabled:cursor-not-allowed disabled:border-surface-border disabled:bg-surface disabled:text-ink-faint',
    ghost: 'disabled:cursor-not-allowed disabled:border-transparent disabled:bg-transparent disabled:text-ink-faint',
    danger: 'disabled:cursor-not-allowed disabled:border-transparent disabled:bg-surface-sunken disabled:text-ink-faint',
};
const BUTTON_DISABLED_LOOK: Record<ButtonVariant, string> = {
    primary: 'cursor-not-allowed border-transparent bg-surface-sunken text-ink-faint',
    secondary: 'cursor-not-allowed border-surface-border bg-surface text-ink-faint',
    ghost: 'cursor-not-allowed border-transparent bg-transparent text-ink-faint',
    danger: 'cursor-not-allowed border-transparent bg-surface-sunken text-ink-faint',
};

// Toggle buttons that are on (IconButton `pressed`). The tint alone is
// ~1.1:1 against the surface, so the 1px primary edge is the cue that isn't
// colour-only (and the one forced-colors mode keeps, as Highlight).
const BUTTON_PRESSED = 'border-primary bg-primary-subtle text-brand forced-colors:border-[color:Highlight]';

// Every size is 44px tall below `sm` (640px): the touch-target minimum on
// phones. The visual sizes (36px md, 32px sm) apply from `sm` up.
const BUTTON_SIZE: Record<ButtonSize, string> = {
    sm: 'h-11 px-3 sm:h-8',
    md: 'h-11 px-4 sm:h-9',
};

const ICON_BUTTON_SIZE: Record<ButtonSize, string> = {
    sm: 'size-11 sm:size-8',
    md: 'size-11 sm:size-9',
};

export interface ButtonClassOptions {
    variant?: ButtonVariant;
    size?: ButtonSize;
    /** Icon-only square button (IconButton). */
    iconOnly?: boolean;
    fullWidth?: boolean;
    /** Force the disabled look on a non-button element (label, link). */
    disabled?: boolean;
    /** Toggle button in its "on" state. Replaces the variant colours. */
    pressed?: boolean;
}

export function buttonClasses({
    variant = 'secondary',
    size = 'md',
    iconOnly = false,
    fullWidth = false,
    disabled = false,
    pressed = false,
}: ButtonClassOptions = {}) {
    return cn(
        BUTTON_BASE,
        focusRing,
        iconOnly ? ICON_BUTTON_SIZE[size] : BUTTON_SIZE[size],
        disabled
            ? BUTTON_DISABLED_LOOK[variant]
            : cn(pressed ? BUTTON_PRESSED : BUTTON_VARIANT[variant], BUTTON_DISABLED_VARIANT[variant]),
        fullWidth && 'w-full',
    );
}

// ── Text controls (Input, Textarea, Select) ─────────────────────────────────

export type ControlSize = 'sm' | 'md';

const CONTROL_HEIGHT: Record<ControlSize, string> = {
    sm: 'h-11 sm:h-9',    // toolbars and filters; lines up with a md Button
    md: 'h-11 sm:h-10',   // forms
};

// 16px text on phones stops iOS zooming into the field; 14px from sm up.
const CONTROL_BASE =
    'block w-full min-w-0 rounded-control border border-strong bg-surface px-3 text-base text-ink ' +
    'transition-colors placeholder:text-ink-faint hover:border-ink-soft sm:text-sm ' +
    'aria-[invalid=true]:border-danger ' +
    'disabled:cursor-not-allowed disabled:border-surface-border disabled:bg-surface-sunken disabled:text-ink-soft';

export function inputClasses({ size = 'md' }: { size?: ControlSize } = {}) {
    return cn(CONTROL_BASE, focusRing, CONTROL_HEIGHT[size]);
}

/**
 * `autoGrow`: one line tall (44px on phones, 36px from sm, like a md Button),
 * no resize handle, scrolls after 128px. The height itself is set by the
 * component (ChatComposer). Default: at least 96px, user-resizable.
 */
/**
 * The control look on a wrapper, for an Input with fixed text before the
 * value (`prefixText`). The <input> inside is borderless; the wrapper takes
 * the border, focus outline, invalid and disabled looks from it.
 */
export function inputGroupClasses({ size = 'md' }: { size?: ControlSize } = {}) {
    return cn(
        'flex w-full min-w-0 items-center rounded-control border border-strong bg-surface text-base text-ink transition-colors hover:border-ink-soft sm:text-sm',
        'has-[[aria-invalid=true]]:border-danger',
        'has-[:disabled]:cursor-not-allowed has-[:disabled]:border-surface-border has-[:disabled]:bg-surface-sunken has-[:disabled]:text-ink-soft',
        'has-[:focus-visible]:outline has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-offset-2 has-[:focus-visible]:outline-focus',
        CONTROL_HEIGHT[size],
    );
}

export function textareaClasses({ autoGrow = false }: { autoGrow?: boolean } = {}) {
    return cn(
        CONTROL_BASE,
        focusRing,
        'leading-6 sm:leading-5',
        // autoGrow: one line is exactly 44px / 36px (line 24/20 + padding 9/7 + 1px borders).
        autoGrow ? 'max-h-32 min-h-11 resize-none overflow-y-auto py-[9px] sm:min-h-9 sm:py-[7px]' : 'min-h-24 resize-y py-2',
    );
}

export function selectClasses({ size = 'md' }: { size?: ControlSize } = {}) {
    return cn(CONTROL_BASE, focusRing, CONTROL_HEIGHT[size], 'cursor-pointer appearance-none pr-9');
}

// ── Cards and links ─────────────────────────────────────────────────────────

export interface CardClassOptions {
    /** The whole card is one click target (button or link). Only then does it get a hover state. */
    interactive?: boolean;
    selected?: boolean;
}

export function cardClasses({ interactive = false, selected = false }: CardClassOptions = {}) {
    // Selected and unselected colours are exclusive branches: without
    // tailwind-merge, two bg-* classes resolve by stylesheet order, not by
    // the order written here.
    return cn(
        'rounded-card border text-ink',
        selected ? 'border-primary bg-primary-subtle' : 'bg-surface',
        interactive && cn('block w-full text-left transition-colors', focusRing),
        interactive && !selected && 'hover:border-strong',
    );
}

// ── Nav and menu items ──────────────────────────────────────────────────────

/**
 * A row in a navigation list (sidebar, a settings sub-nav) or a menu. 44px on
 * phones, 40px from sm, radius 6, 14/500, icons 16px (pass `large` for the
 * 20px sidebar icons). Active = tint + brand text + a 2px primary bar on the
 * left, so the state isn't carried by the ~1.1:1 tint alone. Set
 * aria-current="page" on the active link yourself.
 */
export function navItemClasses({ active = false, large = false }: { active?: boolean; large?: boolean } = {}) {
    return cn(
        'relative flex h-11 w-full items-center gap-3 rounded-control px-3 text-left text-sm font-medium transition-colors sm:h-10 [&_svg]:shrink-0',
        large ? '[&_svg]:size-5' : '[&_svg]:size-4',
        active
            ? "bg-primary-subtle text-brand before:absolute before:inset-y-2 before:left-0 before:w-0.5 before:bg-primary before:content-[''] forced-colors:before:bg-[color:Highlight] forced-colors:before:forced-color-adjust-none"
            : 'text-ink-muted hover:bg-surface-muted hover:text-ink [&_svg]:text-ink-soft',
        focusRing,
    );
}

/** Links inside running text: underlined, because brand blue vs ink is under 3:1. */
export const linkClasses = cn(
    'rounded-badge font-medium text-brand underline decoration-brand/40 underline-offset-2 transition-colors hover:decoration-brand',
    focusRing,
);

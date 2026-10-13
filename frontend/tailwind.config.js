/** @type {import('tailwindcss').Config} */

// Relay design system: direction "Panel Kerja". Reference: DESIGN.md.
//
// Most theme keys are REPLACED, not extended. Tailwind's default palette,
// shadows, blur, gradients, scale transforms, letter-spacing and
// text-transform are switched off on purpose, so `bg-red-50`,
// `shadow-lg shadow-brand-500/30`, `backdrop-blur-md`, `active:scale-95`,
// `bg-gradient-to-*` and `uppercase tracking-widest` produce no CSS at all.
// Do not add them back. Extend a token in globals.css and document it in
// DESIGN.md instead.

const token = (name) => `rgb(var(--${name}) / <alpha-value>)`;

// ── Legacy compatibility (unmigrated pages only) ────────────────────────────
// The brand-50..900 ramp is one set of values, but legacy code uses it two
// ways: as solid fills under white text (bg-brand-600 text-white) and as
// text/tint on the page (text-brand-600, bg-brand-50). No single value works
// for both in dark mode, so text and tint steps get their own variables that
// dark mode re-values (globals.css, --legacy-*). Fills, borders and rings keep
// the raw ramp. Pages must still migrate (DESIGN.md §7); the design check
// flags every brand-[0-9] class.
const LEGACY_BRAND_TEXT = {
    500: token('legacy-text-brand-500'),
    600: token('legacy-text-brand-600'),
    700: token('legacy-text-brand-700'),
    800: token('legacy-text-brand-800'),
    900: token('legacy-text-brand-900'),
};
const LEGACY_BRAND_TINT = {
    50: token('legacy-bg-brand-50'),
    100: token('legacy-bg-brand-100'),
    200: token('legacy-bg-brand-200'),
};
// TEMPORARY. The default palette is off, so these legacy solid fills compiled
// to nothing and left white labels on a white panel (settings delete button,
// "create agent from draft") or removed the only visual (status dots, meter
// bars, the channels test-mode track). Background only, mapped onto tokens so
// they pass contrast in both modes. Delete each line once `grep` finds no use
// of it outside this file (DESIGN.md §10). Never use them in new code.
const LEGACY_SOLID_BG = {
    red: { 500: token('danger'), 600: token('danger-solid'), 700: token('danger-solid-hover') },
    emerald: { 500: token('success'), 600: token('primary'), 700: token('primary-hover') },
    amber: { 500: token('warning') },
    orange: { 500: token('warning') },
};

module.exports = {
    darkMode: 'class',
    content: ['./src/**/*.{js,ts,jsx,tsx,mdx}'],
    corePlugins: {
        textTransform: false,     // no `uppercase` / `capitalize`: write sentence case in the dictionary
        scale: false,             // no `scale-*` / `active:scale-95`
        blur: false,              // no `blur-3xl` blobs
        backdropBlur: false,      // no glass headers or modal scrims
        dropShadow: false,
        backgroundImage: false,   // no `bg-gradient-to-*`
        gradientColorStops: false,
    },
    theme: {
        // ── Colour: semantic tokens only ────────────────────────────────
        colors: {
            transparent: 'transparent',
            current: 'currentColor',
            inherit: 'inherit',
            white: '#FFFFFF',   // QR code backing only; use on-primary for labels
            black: '#000000',   // video letterbox only

            primary: {
                DEFAULT: token('primary'),
                hover: token('primary-hover'),
                subtle: token('primary-subtle'),
            },
            'on-primary': token('on-primary'),
            focus: token('focus'),

            // `text-brand` = links and brand-coloured text (adapts to dark mode).
            // `brand-50..900` = raw mode-independent ramp, legacy only.
            brand: {
                DEFAULT: token('brand'),
                50: token('brand-50'),
                100: token('brand-100'),
                200: token('brand-200'),
                300: token('brand-300'),
                400: token('brand-400'),
                500: token('brand-500'),
                600: token('brand-600'),
                700: token('brand-700'),
                800: token('brand-800'),
                900: token('brand-900'),
            },

            surface: {
                DEFAULT: token('surface'),
                muted: token('surface-muted'),
                sunken: token('surface-sunken'),
                border: token('border'),   // legacy name for the border token
            },
            ink: {
                DEFAULT: token('ink'),
                muted: token('ink-muted'),
                soft: token('ink-soft'),
                faint: token('ink-faint'),
            },

            success: { DEFAULT: token('success'), subtle: token('success-subtle') },
            warning: { DEFAULT: token('warning'), subtle: token('warning-subtle') },
            danger: {
                DEFAULT: token('danger'),
                subtle: token('danger-subtle'),
                solid: token('danger-solid'),
                'solid-hover': token('danger-solid-hover'),
            },
            'on-danger': token('on-danger'),

            // Channel identity. Only for the small channel-type dot, never for buttons.
            wa: { DEFAULT: '#25D366', dark: '#128C7E' },
            ig: { DEFAULT: '#E1306C', dark: '#833AB4' },
        },

        // Bare `border` / `border-b` / `divide-y` get the border token, so no
        // colour class is needed. `border-strong` marks form controls (3:1).
        borderColor: ({ theme }) => ({
            ...theme('colors'),
            DEFAULT: token('border'),
            strong: token('border-strong'),
        }),
        // Legacy splits, see LEGACY_* above.
        textColor: ({ theme }) => ({
            ...theme('colors'),
            brand: { ...theme('colors.brand'), ...LEGACY_BRAND_TEXT },
        }),
        backgroundColor: ({ theme }) => ({
            ...theme('colors'),
            brand: { ...theme('colors.brand'), ...LEGACY_BRAND_TINT },
            ...LEGACY_SOLID_BG,
        }),

        // ── Type: Plus Jakarta Sans, 7-step scale, weights 400/500/600 ──
        fontFamily: {
            sans: ['var(--font-sans)', 'ui-sans-serif', 'system-ui', 'sans-serif'],
            mono: ['ui-monospace', 'SFMono-Regular', 'Menlo', 'Monaco', 'Consolas', 'monospace'],
        },
        fontSize: {
            xs:   ['12px', { lineHeight: '16px' }],                              // meta, badges, table headers
            sm:   ['14px', { lineHeight: '20px' }],                              // UI default: buttons, labels, inputs, lists
            base: ['16px', { lineHeight: '24px' }],                              // paragraphs, empty-state sentence
            lg:   ['18px', { lineHeight: '26px' }],                              // card and modal titles
            xl:   ['22px', { lineHeight: '30px', letterSpacing: '-0.01em' }],    // page title (h1)
            '2xl': ['28px', { lineHeight: '36px', letterSpacing: '-0.015em' }],  // section title (public pages)
            '3xl': ['32px', { lineHeight: '40px', letterSpacing: '-0.02em' }],   // hero, mobile
            '4xl': ['40px', { lineHeight: '48px', letterSpacing: '-0.02em' }],   // hero, sm and up
        },
        fontWeight: {
            normal: '400',
            medium: '500',
            semibold: '600',
            bold: '600',   // legacy alias, clamped to 600. Write font-semibold.
        },
        letterSpacing: {
            normal: '0em',
        },

        // ── Shape ───────────────────────────────────────────────────────
        borderRadius: {
            none: '0px',
            badge: '4px',     // badges, checkboxes, inline code, progress bars
            control: '6px',   // buttons, inputs, selects, tabs, menu and nav items
            card: '10px',     // cards, modals, notices, chat bubbles, popovers
            full: '9999px',   // avatars, status dots, switch only
            // Legacy names, clamped to the scale so unmigrated markup can't
            // render a 16-24px radius. Don't write these in new code.
            sm: '4px',
            DEFAULT: '6px',
            md: '6px',
            lg: '6px',
            xl: '10px',
            '2xl': '10px',
            '3xl': '10px',
        },
        boxShadow: {
            none: 'none',
            overlay: 'var(--shadow-overlay)',   // modal, dropdown, toast. Cards use borders.
        },

        // ── Motion: colour and opacity only, 150ms ──────────────────────
        transitionProperty: {
            none: 'none',
            DEFAULT: 'color, background-color, border-color, text-decoration-color, fill, stroke, opacity',
            colors: 'color, background-color, border-color, text-decoration-color, fill, stroke',
            opacity: 'opacity',
        },
        transitionDuration: {
            DEFAULT: '150ms',
            0: '0ms',
            150: '150ms',
        },
        animation: {
            none: 'none',
            spin: 'spin 1s linear infinite',                           // Spinner only
            pulse: 'pulse 2s cubic-bezier(0.4, 0, 0.6, 1) infinite',   // Skeleton and typing dots only
        },
    },
    plugins: [],
};

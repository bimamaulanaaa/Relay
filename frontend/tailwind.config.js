/** @type {import('tailwindcss').Config} */
module.exports = {
    darkMode: 'class',
    content: ['./src/**/*.{js,ts,jsx,tsx,mdx}'],
    theme: {
        extend: {
            fontFamily: {
                sans: ['Inter', 'system-ui', 'sans-serif'],
            },
            colors: {
                brand: {
                    50:  'rgb(var(--brand-50) / <alpha-value>)',
                    100: 'rgb(var(--brand-100) / <alpha-value>)',
                    200: 'rgb(var(--brand-200) / <alpha-value>)',
                    300: 'rgb(var(--brand-300) / <alpha-value>)',
                    400: 'rgb(var(--brand-400) / <alpha-value>)',
                    500: 'rgb(var(--brand-500) / <alpha-value>)',
                    600: 'rgb(var(--brand-600) / <alpha-value>)',
                    700: 'rgb(var(--brand-700) / <alpha-value>)',
                    800: 'rgb(var(--brand-800) / <alpha-value>)',
                    900: 'rgb(var(--brand-900) / <alpha-value>)',
                },
                surface: {
                    DEFAULT: 'rgb(var(--surface) / <alpha-value>)',
                    muted:   'rgb(var(--surface-muted) / <alpha-value>)',
                    sunken:  'rgb(var(--surface-sunken) / <alpha-value>)',
                    border:  'rgb(var(--surface-border) / <alpha-value>)',
                },
                ink: {
                    DEFAULT: 'rgb(var(--ink) / <alpha-value>)',
                    muted:   'rgb(var(--ink-muted) / <alpha-value>)',
                    soft:    'rgb(var(--ink-soft) / <alpha-value>)',
                    faint:   'rgb(var(--ink-faint) / <alpha-value>)',
                },
                wa: { DEFAULT: '#25D366', dark: '#128C7E' },
                ig: { DEFAULT: '#E1306C', dark: '#833AB4' },
            },
            boxShadow: {
                card: '0 1px 2px rgba(15, 23, 42, 0.04), 0 1px 3px rgba(15, 23, 42, 0.06)',
                soft: '0 4px 16px rgba(15, 23, 42, 0.06)',
            },
        },
    },
    plugins: [],
};

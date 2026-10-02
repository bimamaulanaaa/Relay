'use client';

import { useEffect, useState } from 'react';
import { Sun, Moon } from 'lucide-react';
import { applyTheme, getStoredTheme, type Theme } from '@/lib/theme';
import { useT } from '@/lib/i18n/client';

export default function ThemeToggle({ className = '' }: { className?: string }) {
    const t = useT('common');
    const [theme, setTheme] = useState<Theme>('light');

    useEffect(() => {
        setTheme(getStoredTheme());
    }, []);

    const toggle = () => {
        const next: Theme = theme === 'dark' ? 'light' : 'dark';
        applyTheme(next);
        setTheme(next);
    };

    return (
        <button
            type="button"
            onClick={toggle}
            aria-label={t('theme.toggle')}
            className={`p-2.5 rounded-xl bg-surface border border-surface-border text-ink-soft hover:text-ink hover:bg-surface-muted transition-colors shadow-soft ${className}`}
            title={theme === 'dark' ? t('theme.switchToLight') : t('theme.switchToDark')}
        >
            {theme === 'dark' ? <Sun className="w-5 h-5" /> : <Moon className="w-5 h-5" />}
        </button>
    );
}

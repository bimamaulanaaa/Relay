'use client';

import { useEffect, useState } from 'react';
import { Sun, Moon } from 'lucide-react';
import { applyTheme, getStoredTheme, type Theme } from '@/lib/theme';
import { useT } from '@/lib/i18n/client';
import { IconButton } from '@/components/ui';

/**
 * Icon-only secondary button (44px on phones, 36px from sm) for public page
 * headers, next to LanguageSwitcher. The icon shows the mode it switches to;
 * the name says so. `className` is for positioning only.
 */
export default function ThemeToggle({ className }: { className?: string }) {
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
        <IconButton
            variant="secondary"
            onClick={toggle}
            aria-label={theme === 'dark' ? t('theme.switchToLight') : t('theme.switchToDark')}
            icon={theme === 'dark' ? <Sun /> : <Moon />}
            className={className}
        />
    );
}

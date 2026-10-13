'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import { MessageSquare, BarChart3, LogOut, Smartphone, Bot, Sun, Moon, CreditCard, Settings as SettingsIcon } from 'lucide-react';
import { onAuthStateChanged, signOut } from 'firebase/auth';
import { auth } from '@/lib/firebase';
import { cn } from '@/lib/utils';
import { applyTheme, getStoredTheme, type Theme } from '@/lib/theme';
import { useT } from '@/lib/i18n/client';
import LanguageSwitcher from '@/components/LanguageSwitcher';
import { Logo } from '@/components/Logo';
import { navItemClasses } from '@/components/ui';

// Below xl (1280px) the sidebar is a 64px rail: every item is a 44px icon
// target (40px from sm) whose label is visually hidden but stays its
// accessible name, and `title` shows it on hover. From xl it is 256px wide
// with labels. The rail runs up to xl, not lg, because the inbox opens its
// 320px contact pane from lg (1024px): next to the wide sidebar and the
// 320px list, that left the thread 128px at 1024 (284px on a 1180px iPad
// in landscape). With the rail it keeps 320px at 1024 and 476px at 1180,
// and from xl 384px or more (DESIGN.md §6, Inbox widths). Touch screens never show
// `title`, so no two nav icons may look alike.
const ITEM = (active = false) => cn(navItemClasses({ active, large: true }), 'justify-center xl:justify-start');
const LABEL = 'sr-only xl:not-sr-only xl:truncate';

export default function Sidebar() {
    const pathname = usePathname();
    const router = useRouter();
    const t = useT('nav');
    const tc = useT('common');
    const [theme, setTheme] = useState<Theme>('light');
    // Who is signed in, straight from Firebase (no extra request). The old
    // cached workspace name in localStorage is no longer written by anything,
    // so it could only ever show a stale name; it isn't read any more.
    // undefined = Firebase is still restoring the session, null = nobody
    // (or an account without an email).
    const [email, setEmail] = useState<string | null | undefined>(undefined);

    useEffect(() => {
        setTheme(getStoredTheme());
        return onAuthStateChanged(auth, user => setEmail(user?.email ?? null));
    }, []);

    const handleLogout = async () => {
        // Old JWT flow cached user info in localStorage; the new Firebase flow
        // doesn't, but clear anything lingering from a prior session just in
        // case, then sign out of Firebase properly.
        localStorage.removeItem('token');
        localStorage.removeItem('workspace');
        localStorage.removeItem('agent');
        try { await signOut(auth); } catch { /* ignore */ }
        router.push('/login');
    };

    const toggleTheme = () => {
        const next: Theme = theme === 'dark' ? 'light' : 'dark';
        applyTheme(next);
        setTheme(next);
    };

    const menu = [
        { name: t('inbox'), icon: MessageSquare, href: '/inbox' },
        { name: t('channels'), icon: Smartphone, href: '/channels' },
        { name: t('agents'), icon: Bot, href: '/agents' },
        { name: t('dashboard'), icon: BarChart3, href: '/dashboard' },
        { name: t('billing'), icon: CreditCard, href: '/billing' },
        { name: t('settings'), icon: SettingsIcon, href: '/settings' },
    ];

    const themeLabel = theme === 'dark' ? tc('theme.switchToLight') : tc('theme.switchToDark');

    return (
        // h-dvh: on phones the footer stays above the browser's toolbar.
        // sticky: on pages where the window scrolls, the menu stays in view.
        <div className="sticky top-0 z-20 flex h-dvh w-16 shrink-0 flex-col border-r bg-surface text-ink xl:w-64">
            {/* Brand row: the same 56px as every PanelHeader. The mark sits on
                the nav icons' centre line (rail and wide). */}
            <div className="flex h-14 shrink-0 items-center justify-center border-b xl:justify-start xl:px-5">
                <Logo size={28} className="xl:hidden" />
                <Logo variant="lockup" size={28} className="hidden xl:inline-flex" />
            </div>

            <nav aria-label={t('label')} className="flex-1 space-y-1 overflow-y-auto overflow-x-hidden px-2 py-3 xl:px-3">
                {menu.map(item => {
                    const isActive = pathname.startsWith(item.href);
                    return (
                        <Link
                            key={item.href}
                            href={item.href}
                            aria-current={isActive ? 'page' : undefined}
                            className={ITEM(isActive)}
                            title={item.name}
                        >
                            <item.icon aria-hidden />
                            <span className={LABEL}>{item.name}</span>
                        </Link>
                    );
                })}
            </nav>

            {/* Preferences: language (menu) and theme side by side from xl,
                stacked on the rail. Quieter than the nav: the theme is an icon. */}
            <div className="flex shrink-0 flex-col gap-1 border-t px-2 py-3 xl:flex-row xl:px-3">
                <LanguageSwitcher
                    placement="top-start"
                    className="xl:min-w-0 xl:flex-1"
                    triggerClassName={ITEM()}
                    nameClassName={LABEL}
                />
                <button
                    type="button"
                    onClick={toggleTheme}
                    className={cn(ITEM(), 'xl:w-auto xl:shrink-0')}
                    title={themeLabel}
                >
                    {theme === 'dark' ? <Sun aria-hidden /> : <Moon aria-hidden />}
                    <span className="sr-only">{themeLabel}</span>
                </button>
            </div>

            {/* Account: who is signed in, and the way out. */}
            <div className="shrink-0 border-t px-2 py-3 xl:px-3">
                {/* Space is kept while Firebase restores the session, so the
                    footer doesn't jump when the email arrives. */}
                {email !== null && (
                    <p className={cn('hidden px-3 pb-2 xl:block', email === undefined && 'invisible')}>
                        <span className="block text-xs text-ink-soft">{t('signedInAs')}</span>
                        <span className="block truncate text-sm font-medium text-ink" title={email}>
                            {email ?? ' '}
                        </span>
                    </p>
                )}
                <button type="button" onClick={handleLogout} className={ITEM()} title={t('logout')}>
                    <LogOut aria-hidden />
                    <span className={LABEL}>{t('logout')}</span>
                </button>
            </div>
        </div>
    );
}

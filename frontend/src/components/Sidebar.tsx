'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import { MessageSquare, LayoutDashboard, LogOut, Blocks, Bot, Sun, Moon, CreditCard, Settings as SettingsIcon } from 'lucide-react';
import { signOut } from 'firebase/auth';
import { auth } from '@/lib/firebase';
import { cn } from '@/lib/utils';
import { applyTheme, getStoredTheme, type Theme } from '@/lib/theme';
import { useT } from '@/lib/i18n/client';
import LanguageSwitcher from '@/components/LanguageSwitcher';

export default function Sidebar() {
    const pathname = usePathname();
    const router = useRouter();
    const t = useT('nav');
    const tc = useT('common');
    const [workspace, setWorkspace] = useState<any>(null);
    const [theme, setTheme] = useState<Theme>('light');

    useEffect(() => {
        const wsStr = localStorage.getItem('workspace');
        if (wsStr) setWorkspace(JSON.parse(wsStr));
        setTheme(getStoredTheme());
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
        { name: t('channels'), icon: Blocks, href: '/channels' },
        { name: t('agents'), icon: Bot, href: '/agents' },
        { name: t('dashboard'), icon: LayoutDashboard, href: '/dashboard' },
        { name: t('billing'), icon: CreditCard, href: '/billing' },
        { name: t('settings'), icon: SettingsIcon, href: '/settings' },
    ];

    return (
        <div className="w-16 md:w-64 h-screen bg-surface text-ink flex flex-col transition-colors duration-300 shrink-0 border-r border-surface-border z-20">
            <div className="h-20 flex items-center justify-center md:justify-start md:px-6 border-b border-surface-border">
                <div className="w-9 h-9 rounded-xl bg-white flex items-center justify-center mr-3 shadow-soft overflow-hidden">
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img src="/logo.png" alt="Relay" className="w-full h-full object-cover scale-150" />
                </div>
                <span className="text-lg font-semibold tracking-tight text-ink hidden md:block">
                    {workspace?.name || 'Relay'}
                </span>
            </div>

            <div className="flex-1 py-4 overflow-y-auto overflow-x-hidden">
                <nav className="space-y-1 md:px-3">
                    {menu.map(item => {
                        const isActive = pathname.startsWith(item.href);
                        return (
                            <Link
                                key={item.href}
                                href={item.href}
                                className={cn(
                                    "flex items-center justify-center md:justify-start px-3 py-2.5 rounded-lg transition-colors duration-150 group relative",
                                    isActive
                                      ? "bg-brand-50 text-brand-700"
                                      : "text-ink-soft hover:bg-surface-muted hover:text-ink"
                                )}
                                title={item.name}
                            >
                                <item.icon className={cn("w-5 h-5 flex-shrink-0", isActive ? "text-brand-600" : "text-ink-soft group-hover:text-ink")} />
                                <span className={cn("ml-3 hidden md:block font-medium text-sm", isActive ? "text-brand-700" : "text-ink-muted group-hover:text-ink")}>
                                    {item.name}
                                </span>
                                {isActive && (
                                    <div className="absolute left-0 w-1 h-6 bg-brand-500 rounded-r-full md:hidden" />
                                )}
                            </Link>
                        );
                    })}
                </nav>
            </div>

            <div className="p-4 border-t border-surface-border space-y-1">
                <button
                    onClick={toggleTheme}
                    className="flex items-center justify-center md:justify-start w-full px-3 py-2.5 text-ink-soft hover:text-ink hover:bg-surface-muted rounded-lg transition-colors"
                    title={theme === 'dark' ? tc('theme.switchToLight') : tc('theme.switchToDark')}
                    aria-label={tc('theme.toggle')}
                >
                    {theme === 'dark' ? <Sun className="w-5 h-5" /> : <Moon className="w-5 h-5" />}
                    <span className="ml-3 hidden md:block font-medium text-sm">
                        {theme === 'dark' ? tc('theme.light') : tc('theme.dark')}
                    </span>
                </button>
                <LanguageSwitcher
                    placement="top-start"
                    triggerClassName="flex items-center justify-center md:justify-start w-full px-3 py-2.5 text-ink-soft hover:text-ink hover:bg-surface-muted rounded-lg transition-colors"
                    nameClassName="ml-3 hidden md:block font-medium text-sm"
                />
                <button
                    onClick={handleLogout}
                    className="flex items-center justify-center md:justify-start w-full px-3 py-2.5 text-ink-soft hover:text-red-600 hover:bg-red-50 rounded-lg transition-colors group"
                    title={t('logout')}
                >
                    <LogOut className="w-5 h-5" />
                    <span className="ml-3 hidden md:block font-medium text-sm">{t('logout')}</span>
                </button>
            </div>
        </div>
    );
}

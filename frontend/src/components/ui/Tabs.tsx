'use client';

import { createContext, useContext, useId, type KeyboardEvent, type ReactNode } from 'react';
import { cn } from '@/lib/utils';
import { focusRing, focusRingInset } from './styles';

interface TabsContextValue {
    baseId: string;
    value: string;
    onValueChange: (value: string) => void;
}

const TabsContext = createContext<TabsContextValue | null>(null);

function useTabs(component: string) {
    const ctx = useContext(TabsContext);
    if (!ctx) throw new Error(`<${component}> must be inside <Tabs>`);
    return ctx;
}

const idFor = (base: string, kind: 'tab' | 'panel', value: string) =>
    `${base}-${kind}-${value.replace(/[^A-Za-z0-9_-]/g, '_')}`;

/** Generic over the page's own tab union, so `onValueChange={setTab}` type-checks with `useState<'profile' | 'workspace'>`. */
export interface TabsProps<V extends string = string> {
    value: V;
    onValueChange: (value: V) => void;
    children: ReactNode;
    className?: string;
}

/**
 * Switches between sibling views of one page (Settings: Profil / Ruang kerja
 * / Keamanan). Underline style. To pick a filter value (7/30/90 days) use
 * SegmentedControl instead. Mirror `value` to the URL (?tab=) in the page if
 * the view should be linkable.
 *
 *   <Tabs value={tab} onValueChange={setTab}>
 *       <TabList aria-label={t('tabs.label')}>
 *           <Tab value="profile">{t('tabs.profile')}</Tab>
 *           <Tab value="workspace">{t('tabs.workspace')}</Tab>
 *       </TabList>
 *       <TabPanel value="profile">…</TabPanel>
 *       <TabPanel value="workspace">…</TabPanel>
 *   </Tabs>
 */
export function Tabs<V extends string>({ value, onValueChange, children, className }: TabsProps<V>) {
    const baseId = useId();
    // Tab values come from the same union (Tab<V> / TabPanel<V>), so the cast is safe.
    const onChange = onValueChange as (value: string) => void;
    return (
        <TabsContext.Provider value={{ baseId, value, onValueChange: onChange }}>
            <div className={className}>{children}</div>
        </TabsContext.Provider>
    );
}

export interface TabListProps {
    /** Names the tab set for screen readers. */
    'aria-label': string;
    children: ReactNode;
    className?: string;
}

export function TabList({ 'aria-label': label, children, className }: TabListProps) {
    const { onValueChange } = useTabs('TabList');

    // Automatic activation: arrows move focus and select in one step.
    const onKeyDown = (e: KeyboardEvent<HTMLDivElement>) => {
        const tabs = Array.from(e.currentTarget.querySelectorAll<HTMLButtonElement>('[role="tab"]:not([disabled])'));
        const current = tabs.indexOf(document.activeElement as HTMLButtonElement);
        if (current < 0) return;
        let next = -1;
        if (e.key === 'ArrowRight') next = (current + 1) % tabs.length;
        else if (e.key === 'ArrowLeft') next = (current - 1 + tabs.length) % tabs.length;
        else if (e.key === 'Home') next = 0;
        else if (e.key === 'End') next = tabs.length - 1;
        if (next < 0) return;
        e.preventDefault();
        tabs[next].focus();
        const v = tabs[next].dataset.value;
        if (v !== undefined) onValueChange(v);
    };

    return (
        <div
            role="tablist"
            aria-label={label}
            onKeyDown={onKeyDown}
            className={cn('flex gap-1 overflow-x-auto overflow-y-hidden border-b', className)}
        >
            {children}
        </div>
    );
}

export interface TabProps<V extends string = string> {
    value: V;
    /** Optional lucide icon before the label, sized to 16px. */
    icon?: ReactNode;
    disabled?: boolean;
    children: ReactNode;
}

export function Tab<V extends string>({ value, icon, disabled, children }: TabProps<V>) {
    const { baseId, value: selectedValue, onValueChange } = useTabs('Tab');
    const selected = value === selectedValue;
    return (
        <button
            type="button"
            role="tab"
            id={idFor(baseId, 'tab', value)}
            aria-selected={selected}
            aria-controls={idFor(baseId, 'panel', value)}
            tabIndex={selected ? 0 : -1}
            disabled={disabled}
            data-value={value}
            onClick={() => onValueChange(value)}
            className={cn(
                // 44px on phones, 40px from sm.
                'inline-flex h-11 shrink-0 items-center gap-2 whitespace-nowrap rounded-t-control border-b-2 px-3 text-sm font-medium transition-colors sm:h-10 [&_svg]:size-4',
                selected
                    ? 'border-primary text-ink forced-colors:border-[color:Highlight]'
                    : 'border-transparent text-ink-soft hover:text-ink',
                'disabled:cursor-not-allowed disabled:text-ink-faint',
                focusRingInset,
            )}
        >
            {icon}
            {children}
        </button>
    );
}

export interface TabPanelProps<V extends string = string> {
    value: V;
    /**
     * Only for a panel with nothing focusable inside (plain text): makes the
     * panel itself a Tab stop with a focus outline, as the ARIA tabs pattern
     * asks. Panels with fields or buttons leave it off.
     */
    focusable?: boolean;
    children: ReactNode;
    className?: string;
}

/** Rendered only while its tab is selected. Default top spacing 24px. */
export function TabPanel<V extends string>({ value, focusable = false, children, className }: TabPanelProps<V>) {
    const { baseId, value: selectedValue } = useTabs('TabPanel');
    if (value !== selectedValue) return null;
    return (
        <div
            role="tabpanel"
            id={idFor(baseId, 'panel', value)}
            aria-labelledby={idFor(baseId, 'tab', value)}
            tabIndex={focusable ? 0 : undefined}
            className={cn('pt-6', focusable && cn('rounded-control', focusRing), className)}
        >
            {children}
        </div>
    );
}

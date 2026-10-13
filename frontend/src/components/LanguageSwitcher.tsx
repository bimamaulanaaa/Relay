'use client';

import { useEffect, useId, useRef, useState, type KeyboardEvent } from 'react';
import { Check, Languages } from 'lucide-react';
import { LOCALES, LOCALE_LABELS, LOCALE_SHORT_LABELS, type Locale } from '@/lib/i18n/config';
import { useI18n, useT } from '@/lib/i18n/client';
import { cn } from '@/lib/utils';
import { SegmentedControl, buttonClasses, focusRingInset } from '@/components/ui';

interface CompactProps {
    variant?: 'compact';
    className?: string;
    /** Replaces the default trigger look (a secondary Button, like ThemeToggle). The sidebar passes its nav-item classes. */
    triggerClassName?: string;
    /** When set, the trigger shows the full language name with these classes instead of the short code. */
    nameClassName?: string;
    /** Where the menu opens; the sidebar footer needs it to open upwards. */
    placement?: 'bottom-end' | 'top-start';
}

interface LabelledProps {
    variant: 'labelled';
    className?: string;
    /** Keeps the "Language" label for screen readers only, for when the surrounding card already titles it. */
    hideLabel?: boolean;
}

// Compact: an icon button with a menu, for the sidebar and public page headers.
// Labelled: a visible two-option radio group, for Settings.
export default function LanguageSwitcher(props: CompactProps | LabelledProps) {
    return props.variant === 'labelled' ? <LabelledSwitcher {...props} /> : <CompactSwitcher {...props} />;
}

// Same height and look as ThemeToggle next to it: a secondary Button with the
// icon and the short code ("ID"/"EN").
const DEFAULT_TRIGGER = buttonClasses({ variant: 'secondary' });

function CompactSwitcher({ className, triggerClassName, nameClassName, placement = 'bottom-end' }: CompactProps) {
    const { locale: shown, pendingLocale, setLocale } = useI18n();
    // The new language's strings arrive with a server refresh, so show the
    // choice straight away rather than after the round trip.
    const locale = pendingLocale ?? shown;
    const t = useT('common');
    const [open, setOpen] = useState(false);
    const wrapperRef = useRef<HTMLDivElement>(null);
    const triggerRef = useRef<HTMLButtonElement>(null);
    const itemRefs = useRef<(HTMLButtonElement | null)[]>([]);
    const menuId = useId();

    useEffect(() => {
        if (!open) return;
        // Menu pattern: focus lands on the current choice so arrows start there.
        itemRefs.current[LOCALES.indexOf(locale)]?.focus();
        const onPointerDown = (e: PointerEvent) => {
            if (!wrapperRef.current?.contains(e.target as Node)) setOpen(false);
        };
        document.addEventListener('pointerdown', onPointerDown);
        return () => document.removeEventListener('pointerdown', onPointerDown);
        // Only re-run when the menu opens or closes; locale changes close it anyway.
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [open]);

    const closeAndRefocus = () => {
        setOpen(false);
        triggerRef.current?.focus();
    };

    const choose = (next: Locale) => {
        closeAndRefocus();
        if (next !== locale) setLocale(next);
    };

    const onTriggerKeyDown = (e: KeyboardEvent<HTMLButtonElement>) => {
        if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
            e.preventDefault();
            setOpen(true);
        }
    };

    const onMenuKeyDown = (e: KeyboardEvent<HTMLDivElement>) => {
        const items = itemRefs.current.filter((el): el is HTMLButtonElement => !!el);
        const current = items.indexOf(document.activeElement as HTMLButtonElement);
        const focusAt = (i: number) => items[(i + items.length) % items.length]?.focus();
        switch (e.key) {
            case 'ArrowDown': e.preventDefault(); focusAt(current + 1); break;
            case 'ArrowUp': e.preventDefault(); focusAt(current - 1); break;
            case 'Home': e.preventDefault(); focusAt(0); break;
            case 'End': e.preventDefault(); focusAt(items.length - 1); break;
            case 'Escape': e.preventDefault(); closeAndRefocus(); break;
            case 'Tab': setOpen(false); break;
        }
    };

    return (
        <div ref={wrapperRef} className={cn('relative', className)}>
            <button
                ref={triggerRef}
                type="button"
                onClick={() => setOpen(o => !o)}
                onKeyDown={onTriggerKeyDown}
                aria-haspopup="menu"
                aria-expanded={open}
                aria-busy={pendingLocale !== null}
                aria-controls={open ? menuId : undefined}
                aria-label={`${t('language.change')}: ${LOCALE_LABELS[locale]}`}
                title={t('language.change')}
                className={triggerClassName ?? DEFAULT_TRIGGER}
            >
                <Languages aria-hidden />
                {nameClassName ? (
                    <span className={nameClassName}>{LOCALE_LABELS[locale]}</span>
                ) : (
                    <span>{LOCALE_SHORT_LABELS[locale]}</span>
                )}
            </button>

            {open && (
                <div
                    id={menuId}
                    role="menu"
                    aria-label={t('language.label')}
                    onKeyDown={onMenuKeyDown}
                    className={cn(
                        // w-max: on the 64px sidebar rail the menu is wider than its trigger.
                        'absolute z-40 w-max min-w-44 rounded-card border bg-surface p-1 shadow-overlay',
                        placement === 'top-start' ? 'bottom-full left-0 mb-2' : 'top-full right-0 mt-2',
                    )}
                >
                    {LOCALES.map((l, i) => {
                        const selected = l === locale;
                        return (
                            <button
                                key={l}
                                ref={el => { itemRefs.current[i] = el; }}
                                type="button"
                                role="menuitemradio"
                                aria-checked={selected}
                                tabIndex={-1}
                                lang={l}
                                onClick={() => choose(l)}
                                className={cn(
                                    'flex h-11 w-full items-center justify-between gap-3 whitespace-nowrap rounded-control px-3 text-left text-sm transition-colors sm:h-9',
                                    selected ? 'bg-primary-subtle font-medium text-brand' : 'text-ink hover:bg-surface-muted',
                                    focusRingInset,
                                )}
                            >
                                {LOCALE_LABELS[l]}
                                {selected && <Check className="size-4 shrink-0" aria-hidden />}
                            </button>
                        );
                    })}
                </div>
            )}
        </div>
    );
}

function LabelledSwitcher({ className, hideLabel = false }: LabelledProps) {
    const { locale: shown, pendingLocale, setLocale } = useI18n();
    // As in CompactSwitcher: the picked option is selected before its strings arrive.
    const locale = pendingLocale ?? shown;
    const t = useT('common');
    const labelId = useId();

    return (
        // Busy until the new language's strings arrive from the server.
        <div className={className} aria-busy={pendingLocale !== null}>
            <p id={labelId} className={hideLabel ? 'sr-only' : 'mb-1.5 block text-sm font-medium text-ink'}>
                {t('language.label')}
            </p>
            <SegmentedControl
                aria-labelledby={labelId}
                value={locale}
                onValueChange={next => { if (next !== locale) setLocale(next); }}
                // Each language name is written in its own language.
                options={LOCALES.map(l => ({ value: l, label: <span lang={l}>{LOCALE_LABELS[l]}</span> }))}
            />
        </div>
    );
}

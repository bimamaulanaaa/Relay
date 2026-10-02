'use client';

import { useEffect, useId, useRef, useState, type KeyboardEvent } from 'react';
import { Check, Languages } from 'lucide-react';
import { LOCALES, LOCALE_LABELS, LOCALE_SHORT_LABELS, type Locale } from '@/lib/i18n/config';
import { useI18n, useT } from '@/lib/i18n/client';
import { cn } from '@/lib/utils';

interface CompactProps {
    variant?: 'compact';
    className?: string;
    /** Replaces the default trigger look (a bordered icon button like ThemeToggle). */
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

const DEFAULT_TRIGGER =
    'inline-flex items-center gap-1.5 p-2.5 rounded-xl bg-surface border border-surface-border text-ink-soft hover:text-ink hover:bg-surface-muted transition-colors shadow-soft';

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
                <Languages className="w-5 h-5 flex-shrink-0" aria-hidden />
                {nameClassName ? (
                    <span className={nameClassName}>{LOCALE_LABELS[locale]}</span>
                ) : (
                    <span className="text-xs font-semibold leading-5">{LOCALE_SHORT_LABELS[locale]}</span>
                )}
            </button>

            {open && (
                <div
                    id={menuId}
                    role="menu"
                    aria-label={t('language.label')}
                    onKeyDown={onMenuKeyDown}
                    className={cn(
                        'absolute z-50 min-w-[11rem] p-1 bg-surface border border-surface-border rounded-xl shadow-soft',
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
                                    'w-full flex items-center justify-between gap-3 px-3 py-2 text-sm text-left rounded-lg transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-brand-200',
                                    selected
                                        ? 'bg-brand-50 text-brand-700 font-semibold'
                                        : 'text-ink hover:bg-surface-muted focus:bg-surface-muted',
                                )}
                            >
                                {LOCALE_LABELS[l]}
                                {selected && <Check className="w-4 h-4 flex-shrink-0" aria-hidden />}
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
    const radioRefs = useRef<(HTMLButtonElement | null)[]>([]);

    // Radio-group keyboard model: arrows move focus and select in one step.
    const onKeyDown = (e: KeyboardEvent<HTMLButtonElement>, index: number) => {
        let next = -1;
        if (e.key === 'ArrowRight' || e.key === 'ArrowDown') next = (index + 1) % LOCALES.length;
        else if (e.key === 'ArrowLeft' || e.key === 'ArrowUp') next = (index - 1 + LOCALES.length) % LOCALES.length;
        else if (e.key === 'Home') next = 0;
        else if (e.key === 'End') next = LOCALES.length - 1;
        if (next < 0) return;
        e.preventDefault();
        radioRefs.current[next]?.focus();
        if (LOCALES[next] !== locale) setLocale(LOCALES[next]);
    };

    return (
        <div className={className}>
            <p id={labelId} className={hideLabel ? 'sr-only' : 'block text-sm font-medium text-ink-muted mb-1.5'}>
                {t('language.label')}
            </p>
            <div
                role="radiogroup"
                aria-labelledby={labelId}
                aria-busy={pendingLocale !== null}
                className="flex gap-1 bg-surface-muted border border-surface-border rounded-xl p-1 w-fit"
            >
                {LOCALES.map((l, i) => {
                    const selected = l === locale;
                    return (
                        <button
                            key={l}
                            ref={el => { radioRefs.current[i] = el; }}
                            type="button"
                            role="radio"
                            aria-checked={selected}
                            tabIndex={selected ? 0 : -1}
                            lang={l}
                            onClick={() => { if (!selected) setLocale(l); }}
                            onKeyDown={e => onKeyDown(e, i)}
                            className={cn(
                                'px-4 py-2 text-sm font-semibold rounded-lg transition-all focus:outline-none focus-visible:ring-2 focus-visible:ring-brand-200',
                                selected
                                    ? 'bg-brand-500 text-white shadow-sm'
                                    : 'text-ink-soft hover:text-ink hover:bg-surface',
                            )}
                        >
                            {LOCALE_LABELS[l]}
                        </button>
                    );
                })}
            </div>
        </div>
    );
}

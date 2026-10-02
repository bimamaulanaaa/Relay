'use client';

import { useEffect, useState, TextareaHTMLAttributes } from 'react';
import { Maximize2, Minimize2 } from 'lucide-react';
import { useT } from '@/lib/i18n/client';

interface Props extends TextareaHTMLAttributes<HTMLTextAreaElement> {
    title?: string;
}

// Textarea with a small "expand" affordance in the bottom-right corner.
// Clicking it opens a fullscreen editor backed by the same React state,
// so edits in either view stay in sync.
export default function ExpandableTextarea({ title, className, ...props }: Props) {
    const t = useT('common');
    const [expanded, setExpanded] = useState(false);

    useEffect(() => {
        if (!expanded) return;
        const onKey = (e: KeyboardEvent) => {
            if (e.key === 'Escape') setExpanded(false);
        };
        document.addEventListener('keydown', onKey);
        // Lock body scroll while the overlay is open
        const prev = document.body.style.overflow;
        document.body.style.overflow = 'hidden';
        return () => {
            document.removeEventListener('keydown', onKey);
            document.body.style.overflow = prev;
        };
    }, [expanded]);

    return (
        <>
            <div className="relative group">
                <textarea {...props} className={className} />
                <button
                    type="button"
                    onClick={() => setExpanded(true)}
                    aria-label={t('editor.expand')}
                    title={t('editor.expandHint')}
                    className="absolute bottom-2 right-2 p-1.5 rounded-md bg-surface/80 backdrop-blur text-ink-soft hover:text-ink hover:bg-surface border border-surface-border opacity-60 group-hover:opacity-100 focus:opacity-100 transition-opacity"
                >
                    <Maximize2 className="w-3.5 h-3.5" />
                </button>
            </div>

            {expanded && (
                <div className="fixed inset-0 bg-ink/60 z-[60] flex flex-col p-4 sm:p-8 animate-in fade-in">
                    <div className="bg-surface rounded-2xl shadow-soft border border-surface-border flex-1 flex flex-col overflow-hidden max-w-5xl mx-auto w-full">
                        <div className="flex items-center justify-between px-5 py-3 border-b border-surface-border bg-surface-muted/50">
                            <h3 className="text-sm font-semibold text-ink">{title || t('editor.defaultTitle')}</h3>
                            <button
                                type="button"
                                onClick={() => setExpanded(false)}
                                className="flex items-center gap-1.5 text-sm text-ink-soft hover:text-ink px-2.5 py-1.5 rounded-md hover:bg-surface-muted transition-colors"
                            >
                                <Minimize2 className="w-4 h-4" />
                                <span className="hidden sm:inline">{t('editor.collapse')}</span>
                                <span className="hidden sm:inline text-ink-faint text-xs">(Esc)</span>
                            </button>
                        </div>
                        <textarea
                            {...props}
                            autoFocus
                            className="flex-1 w-full px-6 py-5 bg-surface text-ink focus:outline-none resize-none placeholder:text-ink-faint custom-scrollbar text-[15px] leading-relaxed"
                        />
                    </div>
                </div>
            )}
        </>
    );
}

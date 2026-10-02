'use client';

import { useEffect, useState } from 'react';
import { CheckCircle2, XCircle, Info, X } from 'lucide-react';
import { subscribeToasts, subscribeConfirms, type ToastEvent, type ConfirmRequest } from '@/lib/toast';
import { cn } from '@/lib/utils';
import { useT } from '@/lib/i18n/client';

const AUTO_DISMISS_MS = 4000;

export default function Toaster() {
    const t = useT('common');
    const [toasts, setToasts] = useState<ToastEvent[]>([]);
    const [confirms, setConfirms] = useState<ConfirmRequest[]>([]);

    useEffect(() => {
        const unsubT = subscribeToasts(toast => {
            setToasts(prev => [...prev, toast]);
            setTimeout(() => {
                setToasts(prev => prev.filter(x => x.id !== toast.id));
            }, AUTO_DISMISS_MS);
        });
        const unsubC = subscribeConfirms(c => {
            setConfirms(prev => [...prev, c]);
        });
        return () => { unsubT(); unsubC(); };
    }, []);

    const dismiss = (id: string) => setToasts(prev => prev.filter(x => x.id !== id));

    const resolveConfirm = (id: string, ok: boolean) => {
        setConfirms(prev => {
            const target = prev.find(c => c.id === id);
            if (target) target.resolve(ok);
            return prev.filter(c => c.id !== id);
        });
    };

    return (
        <>
            {/* Toast stack */}
            <div className="fixed top-4 right-4 z-[100] flex flex-col gap-2 pointer-events-none">
                {toasts.map(toast => (
                    <div
                        key={toast.id}
                        className={cn(
                            "pointer-events-auto flex items-start gap-3 min-w-[260px] max-w-sm bg-surface border rounded-xl shadow-soft p-3 pr-2 animate-in slide-in-from-right-4 fade-in",
                            toast.type === 'success' && 'border-emerald-200',
                            toast.type === 'error'   && 'border-red-200',
                            toast.type === 'info'    && 'border-surface-border',
                        )}
                    >
                        <span className={cn(
                            "mt-0.5 flex-shrink-0",
                            toast.type === 'success' && 'text-emerald-600',
                            toast.type === 'error'   && 'text-red-600',
                            toast.type === 'info'    && 'text-brand-600',
                        )}>
                            {toast.type === 'success' ? <CheckCircle2 className="w-4 h-4" /> :
                             toast.type === 'error'   ? <XCircle className="w-4 h-4" /> :
                                                    <Info className="w-4 h-4" />}
                        </span>
                        <div className="flex-1 text-sm text-ink leading-snug">{toast.message}</div>
                        <button
                            onClick={() => dismiss(toast.id)}
                            className="text-ink-soft hover:text-ink p-0.5 rounded transition-colors"
                            aria-label={t('actions.dismiss')}
                        >
                            <X className="w-4 h-4" />
                        </button>
                    </div>
                ))}
            </div>

            {/* Confirm dialogs (one at a time, but support a stack just in case) */}
            {confirms.map(req => (
                <div
                    key={req.id}
                    className="fixed inset-0 bg-ink/50 flex items-center justify-center z-[110] p-4 animate-in fade-in"
                    onClick={() => resolveConfirm(req.id, false)}
                >
                    <div
                        onClick={e => e.stopPropagation()}
                        className="bg-surface rounded-xl shadow-soft w-full max-w-sm overflow-hidden border border-surface-border animate-in zoom-in-95"
                    >
                        <div className="p-5">
                            {req.title && (
                                <h3 className="text-base font-semibold text-ink mb-1">{req.title}</h3>
                            )}
                            <p className="text-sm text-ink-muted leading-relaxed">{req.message}</p>
                        </div>
                        <div className="flex justify-end gap-2 px-5 pb-5">
                            <button
                                onClick={() => resolveConfirm(req.id, false)}
                                className="px-4 py-2 text-sm font-medium text-ink-muted hover:bg-surface-muted rounded-lg transition-colors"
                            >
                                {t('actions.cancel')}
                            </button>
                            <button
                                onClick={() => resolveConfirm(req.id, true)}
                                className={cn(
                                    "px-4 py-2 text-sm font-semibold text-white rounded-lg transition-colors",
                                    req.danger
                                        ? "bg-red-600 hover:bg-red-700"
                                        : "bg-brand-600 hover:bg-brand-700"
                                )}
                            >
                                {req.confirmLabel || (req.danger ? t('actions.delete') : t('actions.confirm'))}
                            </button>
                        </div>
                    </div>
                </div>
            ))}
        </>
    );
}

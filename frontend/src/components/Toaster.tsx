'use client';

import { useCallback, useEffect, useRef, useState, type FocusEvent, type PointerEvent } from 'react';
import { CheckCircle2, Info, X, XCircle } from 'lucide-react';
import { subscribeToasts, subscribeConfirms, type ToastEvent, type ConfirmRequest } from '@/lib/toast';
import { cn } from '@/lib/utils';
import { useT } from '@/lib/i18n/client';
import { Button, IconButton, Modal } from '@/components/ui';

// Success and info close after 5s. An error stays until it is dismissed, so
// "Pesan gagal terkirim…" can't vanish before the owner has read it. Every
// timer stops while the mouse is on the stack, focus is in it, or the tab is
// in the background, and resumes with the time it had left.
const NOTICE_MS = 5000;
// The screen-reader copy of a message is removed after this, so someone
// browsing the page doesn't come across it twice.
const ANNOUNCE_MS = 7000;
// More than this on screen and the oldest one goes.
const MAX_TOASTS = 5;

// Errors are tinted with a red edge, like a danger Notice, so they never
// read as "saved". Success and info are plain cards; their icon tells them apart.
const TOAST_STYLE = {
    success: { Icon: CheckCircle2, icon: 'text-success', box: 'border-surface-border bg-surface' },
    error: { Icon: XCircle, icon: 'text-danger', box: 'border-danger bg-danger-subtle' },
    info: { Icon: Info, icon: 'text-brand', box: 'border-surface-border bg-surface' },
} as const;

// Mounted once by the root layout. Toasts float above everything (z-100), in
// the order they arrived (newest last). confirmDialog() requests render as a
// stack of <Modal role="alertdialog">, so they trap focus and handle Esc
// correctly even when opened from inside another Modal (DESIGN.md: Modal).
export default function Toaster() {
    const t = useT('common');
    const [toasts, setToasts] = useState<ToastEvent[]>([]);
    const [announcements, setAnnouncements] = useState<ToastEvent[]>([]);
    const [confirms, setConfirms] = useState<ConfirmRequest[]>([]);
    const [hovered, setHovered] = useState(false);
    const [focused, setFocused] = useState(false);
    const [hidden, setHidden] = useState(false);
    const stackRef = useRef<HTMLDivElement>(null);

    useEffect(() => {
        const unsubT = subscribeToasts(toast => {
            setToasts(prev => {
                // The same message again replaces the one on screen (and is
                // announced again) instead of piling up.
                const rest = prev.filter(x => !(x.type === toast.type && x.message === toast.message));
                return [...rest, toast].slice(-MAX_TOASTS);
            });
            setAnnouncements(prev => [...prev, toast]);
            setTimeout(() => setAnnouncements(prev => prev.filter(x => x.id !== toast.id)), ANNOUNCE_MS);
        });
        const unsubC = subscribeConfirms(c => {
            setConfirms(prev => [...prev, c]);
        });
        const onVisibility = () => setHidden(document.visibilityState === 'hidden');
        onVisibility();
        document.addEventListener('visibilitychange', onVisibility);
        return () => { unsubT(); unsubC(); document.removeEventListener('visibilitychange', onVisibility); };
    }, []);

    // A dismissed toast takes its focused button with it, without a blur event
    // in every browser: recheck where focus is whenever the stack changes.
    useEffect(() => {
        if (!stackRef.current?.contains(document.activeElement)) setFocused(false);
    }, [toasts]);

    const dismiss = useCallback((id: string) => setToasts(prev => prev.filter(x => x.id !== id)), []);

    const resolveConfirm = (id: string, ok: boolean) => {
        setConfirms(prev => {
            const target = prev.find(c => c.id === id);
            if (target) target.resolve(ok);
            return prev.filter(c => c.id !== id);
        });
    };

    // Hover pauses only for a mouse: a tap has no "leave", so it would pause forever.
    const onPointerEnter = (e: PointerEvent) => { if (e.pointerType === 'mouse') setHovered(true); };
    const onPointerLeave = (e: PointerEvent) => { if (e.pointerType === 'mouse') setHovered(false); };
    const onBlur = (e: FocusEvent<HTMLDivElement>) => {
        if (!e.currentTarget.contains(e.relatedTarget as Node | null)) setFocused(false);
    };
    const paused = hovered || focused || hidden;

    return (
        <>
            {/* Toast stack, top right (full width on phones), one fixed width so
                a stack lines up. It isn't a live region itself: the
                visually hidden regions below announce each message once,
                as text only (the dismiss buttons would be read too). */}
            <div
                ref={stackRef}
                data-toast-region=""
                className="pointer-events-none fixed inset-x-4 top-4 z-[100] flex flex-col items-end gap-2 sm:left-auto sm:w-96"
                onPointerEnter={onPointerEnter}
                onPointerLeave={onPointerLeave}
                onFocus={() => setFocused(true)}
                onBlur={onBlur}
            >
                {toasts.map(toast => (
                    <ToastCard key={toast.id} toast={toast} paused={paused} onDismiss={dismiss} dismissLabel={t('actions.dismiss')} />
                ))}
            </div>

            {/* Always in the DOM, so screen readers announce each new toast
                exactly once: success/info politely, errors at once.
                aria-atomic=false reads only the message that was added. */}
            <div className="sr-only">
                <div role="status" aria-live="polite" aria-atomic="false">
                    {announcements.filter(a => a.type !== 'error').map(a => <p key={a.id}>{a.message}</p>)}
                </div>
                <div role="alert" aria-live="assertive" aria-atomic="false">
                    {announcements.filter(a => a.type === 'error').map(a => <p key={a.id}>{a.message}</p>)}
                </div>
            </div>

            {confirms.map(req => (
                <ConfirmModal key={req.id} req={req} onResolve={ok => resolveConfirm(req.id, ok)} />
            ))}
        </>
    );
}

function ToastCard({
    toast,
    paused,
    onDismiss,
    dismissLabel,
}: {
    toast: ToastEvent;
    paused: boolean;
    onDismiss: (id: string) => void;
    dismissLabel: string;
}) {
    const { Icon, icon, box } = TOAST_STYLE[toast.type];
    // Time left before it closes; null = stays until dismissed (errors).
    const remaining = useRef<number | null>(toast.type === 'error' ? null : NOTICE_MS);

    useEffect(() => {
        const ms = remaining.current;
        if (paused || ms === null) return;
        const started = Date.now();
        const timer = window.setTimeout(() => onDismiss(toast.id), ms);
        return () => {
            window.clearTimeout(timer);
            remaining.current = Math.max(0, ms - (Date.now() - started));
        };
    }, [paused, onDismiss, toast.id]);

    return (
        <div className={cn('pointer-events-auto flex w-full items-start gap-3 rounded-card border p-3 pr-2 text-ink shadow-overlay', box)}>
            <Icon aria-hidden className={cn('mt-0.5 size-4 shrink-0', icon)} />
            <p className="min-w-0 flex-1 text-sm">{toast.message}</p>
            <IconButton
                size="sm"
                aria-label={dismissLabel}
                icon={<X />}
                onClick={() => onDismiss(toast.id)}
                // Centre the 44px (phone) / 32px button on the first text line.
                className="-my-3 -mr-1.5 sm:-my-1.5 sm:mr-0"
            />
        </div>
    );
}

function ConfirmModal({ req, onResolve }: { req: ConfirmRequest; onResolve: (ok: boolean) => void }) {
    const t = useT('common');
    const cancelRef = useRef<HTMLButtonElement>(null);
    const confirmRef = useRef<HTMLButtonElement>(null);
    return (
        <Modal
            open
            role="alertdialog"
            size="sm"
            onClose={() => onResolve(false)}
            // The title names the dialog. Without one, the message does.
            title={req.title ?? req.message}
            description={req.title ? req.message : undefined}
            // A destructive confirm starts on Cancel, the safe choice.
            initialFocusRef={req.danger ? cancelRef : confirmRef}
            footer={
                <>
                    <Button ref={cancelRef} onClick={() => onResolve(false)}>
                        {t('actions.cancel')}
                    </Button>
                    <Button ref={confirmRef} variant={req.danger ? 'danger' : 'primary'} onClick={() => onResolve(true)}>
                        {req.confirmLabel || (req.danger ? t('actions.delete') : t('actions.confirm'))}
                    </Button>
                </>
            }
        />
    );
}

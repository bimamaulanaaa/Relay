'use client';

import {
    useEffect,
    useId,
    useRef,
    useState,
    type KeyboardEvent,
    type MouseEvent,
    type ReactNode,
    type RefObject,
} from 'react';
import { createPortal } from 'react-dom';
import { X } from 'lucide-react';
import { cn } from '@/lib/utils';
import { useT } from '@/lib/i18n/client';
import { IconButton } from './IconButton';

const FOCUSABLE = [
    'a[href]',
    'button:not([disabled])',
    'input:not([disabled]):not([type="hidden"])',
    'select:not([disabled])',
    'textarea:not([disabled])',
    '[tabindex]:not([tabindex="-1"])',
    '[contenteditable="true"]',
].join(',');

// Open dialogs, oldest first. Only the topmost one handles Tab and Esc and
// keeps focus, so a confirmDialog() opened from inside a Modal (or a Modal
// opened from another) works by keyboard, and Esc closes only the top one.
const stack: symbol[] = [];
const isTop = (key: symbol) => stack[stack.length - 1] === key;

const SIZE = {
    sm: 'sm:max-w-sm',    // 384px: confirmations
    md: 'sm:max-w-lg',    // 512px: short forms, pickers (default)
    lg: 'sm:max-w-2xl',   // 672px: long forms, the AI builder chat
    xl: 'sm:max-w-5xl',   // 1024px: full-screen editors (ExpandableTextarea)
} as const;

export interface ModalProps {
    open: boolean;
    /** Called on Esc, scrim click and the close button. Set your `open` state to false here. */
    onClose: () => void;
    /** Required: names the dialog for screen readers (aria-labelledby). 18/26 semibold. */
    title: ReactNode;
    /** One sentence under the title (aria-describedby). */
    description?: ReactNode;
    /** Scrollable body, 20px side padding. Optional: a confirmation can be title + description + footer. */
    children?: ReactNode;
    /** Action row under a divider: Cancel (secondary) then the main action. Right-aligned on desktop, stacked on phones. */
    footer?: ReactNode;
    size?: keyof typeof SIZE;
    /** false while saving: Esc, scrim click and the close button are disabled. */
    dismissible?: boolean;
    /** Element to focus on open. Default: the first focusable element in the body/footer. */
    initialFocusRef?: RefObject<HTMLElement | null>;
    /** Panel layout only, e.g. "h-[80vh]" for the AI builder chat. */
    className?: string;
    /** `alertdialog` for a confirmation that interrupts (confirmDialog uses it). Default `dialog`. */
    role?: 'dialog' | 'alertdialog';
}

/**
 * Dialog in a portal: flat black 50% scrim (no blur), focus trapped inside,
 * Esc closes, focus returns to the trigger, page scroll locked (globals.css).
 * Dialogs stack: each one opened later sits above the previous ones (z-50
 * and up) and takes over Tab, Esc and focus until it closes. confirmDialog()
 * renders through this same component, so it works from inside a Modal.
 * Toasts (z-100) stay above every dialog.
 */
export function Modal({ open, ...rest }: ModalProps) {
    const [mounted, setMounted] = useState(false);
    useEffect(() => setMounted(true), []);
    if (!open || !mounted) return null;
    return createPortal(<ModalPanel {...rest} />, document.body);
}

function ModalPanel({
    onClose,
    title,
    description,
    children,
    footer,
    size = 'md',
    dismissible = true,
    initialFocusRef,
    className,
    role = 'dialog',
}: Omit<ModalProps, 'open'>) {
    const tc = useT('common');
    const panelRef = useRef<HTMLDivElement>(null);
    const pressStartedOnScrim = useRef(false);
    const titleId = useId();
    const descId = useId();
    const [key] = useState(() => Symbol('modal'));
    const [depth] = useState(() => stack.length);

    // Join the stack, focus in on open; leave it and return focus to the
    // trigger on close. Runs once per opening.
    useEffect(() => {
        stack.push(key);
        const previous = document.activeElement instanceof HTMLElement ? document.activeElement : null;
        const panel = panelRef.current;
        if (panel) {
            const candidates = Array.from(panel.querySelectorAll<HTMLElement>(FOCUSABLE));
            const target =
                initialFocusRef?.current ??
                candidates.find(el => !el.hasAttribute('data-modal-close')) ??
                candidates[0] ??
                panel;
            target.focus();
        }
        // If focus leaves the topmost dialog (a click on the page behind a
        // non-modal toast, a script), bring it back.
        const onFocusIn = (e: FocusEvent) => {
            if (!isTop(key) || !panelRef.current) return;
            const target = e.target as Node | null;
            if (target && !panelRef.current.contains(target) && !(target as HTMLElement).closest?.('[data-toast-region]')) {
                panelRef.current.focus();
            }
        };
        document.addEventListener('focusin', onFocusIn);
        return () => {
            document.removeEventListener('focusin', onFocusIn);
            const i = stack.indexOf(key);
            if (i >= 0) stack.splice(i, 1);
            if (previous?.isConnected) previous.focus();
        };
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, []);

    const onKeyDown = (e: KeyboardEvent<HTMLDivElement>) => {
        // React events bubble through portals to the parent component's tree,
        // so a nested dialog's keys can reach this handler: ignore them
        // unless this dialog is the top one.
        if (!isTop(key)) return;
        if (e.key === 'Escape') {
            e.stopPropagation();
            if (dismissible) onClose();
            return;
        }
        if (e.key !== 'Tab' || !panelRef.current) return;
        const items = Array.from(panelRef.current.querySelectorAll<HTMLElement>(FOCUSABLE)).filter(
            el => el.offsetParent !== null || el === document.activeElement,
        );
        if (items.length === 0) {
            e.preventDefault();
            panelRef.current.focus();
            return;
        }
        const first = items[0];
        const last = items[items.length - 1];
        if (e.shiftKey && (document.activeElement === first || document.activeElement === panelRef.current)) {
            e.preventDefault();
            last.focus();
        } else if (!e.shiftKey && document.activeElement === last) {
            e.preventDefault();
            first.focus();
        }
    };

    // Close only when the press both started and ended on the scrim, so a
    // text selection dragged out of the panel doesn't dismiss it.
    const onScrimMouseDown = (e: MouseEvent<HTMLDivElement>) => {
        pressStartedOnScrim.current = e.target === e.currentTarget;
        if (pressStartedOnScrim.current) e.preventDefault(); // keep focus inside the panel
    };
    const onScrimClick = (e: MouseEvent<HTMLDivElement>) => {
        if (dismissible && pressStartedOnScrim.current && e.target === e.currentTarget) onClose();
    };

    return (
        <div
            className="fixed inset-0 z-50 flex items-center justify-center overflow-y-auto bg-black/50 p-4"
            style={depth > 0 ? { zIndex: 50 + depth } : undefined}
            onMouseDown={onScrimMouseDown}
            onClick={onScrimClick}
        >
            <div
                ref={panelRef}
                role={role}
                aria-modal="true"
                aria-labelledby={titleId}
                aria-describedby={description ? descId : undefined}
                tabIndex={-1}
                onKeyDown={onKeyDown}
                className={cn(
                    'relative flex max-h-[calc(100dvh-2rem)] w-full flex-col rounded-card border bg-surface text-ink shadow-overlay focus:outline-none',
                    SIZE[size],
                    className,
                )}
            >
                <div className={cn('flex shrink-0 items-start gap-4 px-5 pt-5', children ? 'pb-1' : 'pb-5')}>
                    <div className="min-w-0 flex-1">
                        <h2 id={titleId} className="text-lg font-semibold text-ink">
                            {title}
                        </h2>
                        {description && (
                            <p id={descId} className="mt-1 text-sm text-ink-soft">
                                {description}
                            </p>
                        )}
                    </div>
                    {dismissible && (
                        // 44px on phones, 32px from sm (IconButton sm).
                        <IconButton
                            data-modal-close=""
                            aria-label={tc('actions.close')}
                            icon={<X />}
                            size="sm"
                            onClick={onClose}
                            className="-mr-3 -mt-2.5 sm:-mr-2 sm:-mt-1"
                        />
                    )}
                </div>
                {children && <div className="min-h-0 flex-1 overflow-y-auto px-5 py-4">{children}</div>}
                {footer && (
                    <div className="flex shrink-0 flex-col-reverse gap-2 border-t px-5 py-4 sm:flex-row sm:items-center sm:justify-end">
                        {footer}
                    </div>
                )}
            </div>
        </div>
    );
}

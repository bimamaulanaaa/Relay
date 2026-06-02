'use client';

export type ToastType = 'success' | 'error' | 'info';

export interface ToastEvent {
    id: string;
    type: ToastType;
    message: string;
}

type Listener = (toast: ToastEvent) => void;
const listeners = new Set<Listener>();

export const toast = {
    success: (message: string) => emit('success', message),
    error:   (message: string) => emit('error', message),
    info:    (message: string) => emit('info', message),
};

function emit(type: ToastType, message: string) {
    const event: ToastEvent = {
        id: Math.random().toString(36).slice(2) + Date.now().toString(36),
        type,
        message,
    };
    listeners.forEach(l => l(event));
}

export function subscribeToasts(listener: Listener): () => void {
    listeners.add(listener);
    return () => listeners.delete(listener);
}

// Confirm dialog — promise-based replacement for window.confirm
export interface ConfirmRequest {
    id: string;
    message: string;
    title?: string;
    confirmLabel?: string;
    danger?: boolean;
    resolve: (ok: boolean) => void;
}

const confirmListeners = new Set<(req: ConfirmRequest) => void>();

export function confirmDialog(opts: { message: string; title?: string; confirmLabel?: string; danger?: boolean }): Promise<boolean> {
    return new Promise(resolve => {
        const req: ConfirmRequest = {
            id: Math.random().toString(36).slice(2),
            message: opts.message,
            title: opts.title,
            confirmLabel: opts.confirmLabel,
            danger: opts.danger,
            resolve,
        };
        confirmListeners.forEach(l => l(req));
    });
}

export function subscribeConfirms(listener: (req: ConfirmRequest) => void): () => void {
    confirmListeners.add(listener);
    return () => confirmListeners.delete(listener);
}

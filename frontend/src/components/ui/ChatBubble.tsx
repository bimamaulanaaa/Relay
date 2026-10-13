import type { ReactNode } from 'react';
import { AlertCircle, Bot, Check, CheckCheck, Clock } from 'lucide-react';
import { cn } from '@/lib/utils';

/**
 * Who wrote an outgoing message. "AI" and the agent name are never
 * translated. The team label comes from the page's dictionary
 * (id "Tim", en "Team").
 */
export type ChatSender =
    | { kind: 'ai'; agent?: string | null }
    | { kind: 'team'; label: string }
    | { kind: 'contact'; label: string };

/** Delivery states. Show one only when the backend actually reports it. */
export type DeliveryStatus = 'sending' | 'sent' | 'delivered' | 'read' | 'failed';

export interface ChatDelivery {
    status: DeliveryStatus;
    /**
     * Translated state, e.g. "Dibaca". For sending/sent/delivered/read it is
     * read by screen readers next to the tick. For `failed` it is shown as
     * visible red text ("Gagal terkirim"), because a reply that never arrived
     * must not look like one that did.
     */
    label: string;
}

export interface ChatBubbleProps {
    /** in = from the customer (or the AI builder in the wizard), out = sent by this business. */
    direction: 'in' | 'out';
    /** Label above the bubble: "AI · Asisten Toko" or "Tim". Omit for consecutive messages from the same sender. */
    sender?: ChatSender;
    /** Pre-formatted time (formatDate(ts, { hour: '2-digit', minute: '2-digit' })). */
    time?: string;
    /** Real delivery state from the backend. Omit it when the backend doesn't report one. */
    delivery?: ChatDelivery;
    /**
     * An image or video at the top of the bubble: pass the bare <img>/<video>
     * (no classes needed). It is shown full bubble width, radius 6, at most
     * 320px tall. A video gets a black letterbox. Caption goes in children.
     */
    media?: ReactNode;
    /** The message: <FormattedText syntax="whatsapp" text={…} /> for chats, syntax="markdown" for AI-builder replies. Optional when `media` has no caption. */
    children?: ReactNode;
    /**
     * One small action under the bubble, e.g. for a failed message:
     * <Button size="sm" variant="ghost" leadingIcon={<RotateCw />} onClick={resend}>{t('chat.resend')}</Button>
     */
    action?: ReactNode;
    className?: string;
}

// `failed` is drawn separately, as visible text.
const STATUS_ICON: Record<DeliveryStatus, { Icon: typeof Check; className: string }> = {
    sending: { Icon: Clock, className: 'text-ink-soft' },
    sent: { Icon: Check, className: 'text-ink-soft' },
    delivered: { Icon: CheckCheck, className: 'text-ink-soft' },
    read: { Icon: CheckCheck, className: 'text-brand' },
    failed: { Icon: AlertCircle, className: 'text-danger' },
};

function senderText(sender: ChatSender) {
    if (sender.kind === 'ai') return sender.agent ? `AI · ${sender.agent}` : 'AI';
    return sender.label;
}

/**
 * One chat message. Outgoing: primary-subtle background with ink text.
 * Incoming: surface with a border. Radius 10, no tail, no shadow. Text is
 * 14/20. The sender label is how a reader tells AI from human replies.
 *
 * Spacing: space-y-1 inside a run from one sender, mt-4 between runs.
 */
export function ChatBubble({ direction, sender, time, delivery, media, children, action, className }: ChatBubbleProps) {
    const out = direction === 'out';
    const statusIcon = delivery ? STATUS_ICON[delivery.status] : null;
    const failed = delivery?.status === 'failed';
    const hasText = children !== undefined && children !== null && children !== false && children !== '';
    return (
        <div className={cn('flex flex-col gap-1', out ? 'items-end' : 'items-start', className)}>
            {sender && (
                <span
                    className={cn(
                        'inline-flex items-center gap-1 px-1 text-xs font-medium',
                        sender.kind === 'ai' ? 'text-brand' : 'text-ink-soft',
                    )}
                >
                    {sender.kind === 'ai' && <Bot aria-hidden className="size-3.5" />}
                    {senderText(sender)}
                </span>
            )}
            <div
                className={cn(
                    'max-w-[85%] rounded-card text-sm text-ink [overflow-wrap:anywhere] sm:max-w-[75%]',
                    media ? 'w-64 p-1 sm:w-72' : 'px-3 py-2',
                    out ? 'bg-primary-subtle' : 'border bg-surface',
                    // A failed outgoing bubble keeps a red edge so it stands out while scrolling.
                    failed && 'border border-danger',
                )}
            >
                {media && (
                    <div className="overflow-hidden rounded-control [&_img]:block [&_img]:max-h-80 [&_img]:w-full [&_img]:object-cover [&_video]:block [&_video]:max-h-80 [&_video]:w-full [&_video]:bg-black">
                        {media}
                    </div>
                )}
                {hasText && <div className={cn(media && 'px-2 pb-1 pt-1.5')}>{children}</div>}
            </div>
            {(time || statusIcon) && (
                <span className="inline-flex items-center gap-1 px-1 text-xs tabular-nums text-ink-soft">
                    {time}
                    {statusIcon && delivery && !failed && (
                        <span title={delivery.label} className="inline-flex">
                            <statusIcon.Icon aria-hidden className={cn('size-3.5', statusIcon.className)} />
                            <span className="sr-only">{delivery.label}</span>
                        </span>
                    )}
                    {failed && delivery && (
                        <span className="inline-flex items-center gap-1 font-medium text-danger">
                            <AlertCircle aria-hidden className="size-3.5" />
                            {delivery.label}
                        </span>
                    )}
                </span>
            )}
            {action && <div className="flex">{action}</div>}
        </div>
    );
}

export interface ChatTypingProps {
    /** Visible and announced, e.g. t('chat.typing', { name: agentName }) → "Asisten Toko sedang mengetik…". */
    label: string;
    className?: string;
}

/** Incoming-side "typing" row. The dots pulse in opacity only. */
export function ChatTyping({ label, className }: ChatTypingProps) {
    return (
        <div role="status" className={cn('flex items-start', className)}>
            <div className="inline-flex items-center gap-2 rounded-card border bg-surface px-3 py-2 text-sm text-ink-soft">
                <span aria-hidden className="inline-flex gap-1">
                    <span className="size-1.5 animate-pulse rounded-full bg-ink-faint" />
                    <span className="size-1.5 animate-pulse rounded-full bg-ink-faint [animation-delay:300ms]" />
                    <span className="size-1.5 animate-pulse rounded-full bg-ink-faint [animation-delay:600ms]" />
                </span>
                {label}
            </div>
        </div>
    );
}

/** Day separator in a thread: "Hari ini", "Kemarin", "Jumat, 2 Okt". 12px, sentence case. */
export function ChatDayDivider({ label, className }: { label: string; className?: string }) {
    return (
        <div className={cn('flex items-center gap-3 py-2 text-xs text-ink-soft', className)}>
            <span aria-hidden className="flex-1 border-t" />
            <span>{label}</span>
            <span aria-hidden className="flex-1 border-t" />
        </div>
    );
}

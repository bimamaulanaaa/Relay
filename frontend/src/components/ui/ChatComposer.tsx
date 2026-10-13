'use client';

import { useId, useLayoutEffect, useRef, type FormEvent, type KeyboardEvent, type ReactNode, type Ref } from 'react';
import { FileText, Play, Send, X } from 'lucide-react';
import { cn } from '@/lib/utils';
import { IconButton } from './IconButton';
import { textareaClasses } from './styles';

export interface ChatComposerProps {
    value: string;
    onValueChange: (value: string) => void;
    /** Called by Enter (without Shift) and by the send button, only when sending is allowed. Don't clear the draft until the send succeeds. */
    onSend: () => void;
    /** Translated name of the text field, e.g. t('composer.label') "Tulis balasan". */
    'aria-label': string;
    /** Translated name of the send button, e.g. t('composer.send') "Kirim". */
    sendLabel: string;
    /** An example, e.g. "Tulis balasan…". Not the only label. */
    placeholder?: string;
    /** Left of the field: <FileButton iconOnly variant="ghost" aria-label={…} leadingIcon={<Paperclip />} …/>. */
    attach?: ReactNode;
    /** Above the field: the pending files, one <ComposerAttachment> each. */
    attachments?: ReactNode;
    /** Default: there is text, or there are attachments. Pass your own rule when it differs. */
    canSend?: boolean;
    /** The send is in flight: the send button shows a spinner and blocks, the field stays editable. */
    sending?: boolean;
    /** Nothing can be sent (no connection, uploading). Say why in `hint`. */
    disabled?: boolean;
    /** One short line under the field, e.g. why it is disabled. */
    hint?: ReactNode;
    textareaRef?: Ref<HTMLTextAreaElement>;
    className?: string;
}

function assignRef<T>(ref: Ref<T> | undefined, value: T | null) {
    if (typeof ref === 'function') ref(value);
    else if (ref) (ref as { current: T | null }).current = value;
}

/**
 * The one chat composer: inbox replies, the AI builder (agents page) and the
 * onboarding builder. A one-line field that grows to 128px, Enter sends,
 * Shift+Enter adds a line, and Enter while an IME is composing does nothing.
 *
 *   <ChatComposer value={draft} onValueChange={setDraft} onSend={send}
 *       aria-label={t('composer.label')} placeholder={t('composer.placeholder')} sendLabel={t('composer.send')}
 *       attach={<FileButton iconOnly variant="ghost" aria-label={t('composer.attach')} leadingIcon={<Paperclip />} accept="image/*,video/*" onFiles={pick} />}
 *       attachments={pending && <ComposerAttachment name={pending.file.name} … />}
 *       sending={sending} />
 *
 * Place it at the bottom of the pane in `border-t bg-surface p-3`.
 */
export function ChatComposer({
    value,
    onValueChange,
    onSend,
    'aria-label': ariaLabel,
    sendLabel,
    placeholder,
    attach,
    attachments,
    canSend,
    sending = false,
    disabled = false,
    hint,
    textareaRef,
    className,
}: ChatComposerProps) {
    const inner = useRef<HTMLTextAreaElement | null>(null);
    const hintId = useId();
    const hasAttachments = attachments !== undefined && attachments !== null && attachments !== false;
    const allowed = !disabled && !sending && (canSend ?? (value.trim() !== '' || hasAttachments));

    // Grow with the content up to the CSS max-height (128px), then scroll.
    useLayoutEffect(() => {
        const el = inner.current;
        if (!el) return;
        el.style.height = 'auto';
        el.style.height = `${el.scrollHeight + (el.offsetHeight - el.clientHeight)}px`;
    }, [value]);

    const submit = (e?: FormEvent) => {
        e?.preventDefault();
        if (allowed) onSend();
    };

    const onKeyDown = (e: KeyboardEvent<HTMLTextAreaElement>) => {
        if (e.key !== 'Enter' || e.shiftKey || e.nativeEvent.isComposing) return;
        e.preventDefault();
        submit();
    };

    return (
        <form onSubmit={submit} className={cn('space-y-2', className)}>
            {hasAttachments && <div className="flex flex-wrap gap-2">{attachments}</div>}
            <div className="flex items-end gap-2">
                {attach}
                <textarea
                    ref={el => { inner.current = el; assignRef(textareaRef, el); }}
                    rows={1}
                    value={value}
                    onChange={e => onValueChange(e.target.value)}
                    onKeyDown={onKeyDown}
                    aria-label={ariaLabel}
                    aria-describedby={hint ? hintId : undefined}
                    placeholder={placeholder}
                    disabled={disabled}
                    className={cn(textareaClasses({ autoGrow: true }), 'flex-1')}
                />
                <IconButton
                    type="submit"
                    variant="primary"
                    aria-label={sendLabel}
                    icon={<Send />}
                    loading={sending}
                    disabled={!allowed && !sending}
                />
            </div>
            {hint && (
                <p id={hintId} className="text-xs text-ink-soft">
                    {hint}
                </p>
            )}
        </form>
    );
}

export interface ComposerAttachmentProps {
    /** File name, shown truncated. */
    name: string;
    /** e.g. the formatted size "1,2 MB" or "Diunggah". */
    meta?: ReactNode;
    /** image: shows `previewSrc` as a thumbnail; video and file show an icon. */
    kind?: 'image' | 'video' | 'file';
    previewSrc?: string;
    onRemove: () => void;
    /** Translated, e.g. t('composer.removeAttachment', { name }). */
    removeLabel: string;
    /** Extra content under the name, e.g. a small Input for a note. */
    children?: ReactNode;
    className?: string;
}

/** One pending file above the composer: 48px thumbnail or icon, name, meta and a remove button. */
export function ComposerAttachment({ name, meta, kind = 'file', previewSrc, onRemove, removeLabel, children, className }: ComposerAttachmentProps) {
    return (
        <div className={cn('flex min-w-0 max-w-full items-center gap-3 rounded-card border bg-surface-muted p-2 sm:max-w-xs', className)}>
            <span className="flex size-12 shrink-0 items-center justify-center overflow-hidden rounded-control border bg-surface-sunken text-ink-soft [&_svg]:size-4">
                {kind === 'image' && previewSrc ? (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img src={previewSrc} alt="" className="size-full object-cover" />
                ) : kind === 'video' ? (
                    <Play aria-hidden />
                ) : (
                    <FileText aria-hidden />
                )}
            </span>
            <span className="min-w-0 flex-1">
                <span className="block truncate text-sm font-medium text-ink">{name}</span>
                {meta && <span className="block truncate text-xs tabular-nums text-ink-soft">{meta}</span>}
                {children}
            </span>
            <IconButton size="sm" aria-label={removeLabel} icon={<X />} onClick={onRemove} />
        </div>
    );
}

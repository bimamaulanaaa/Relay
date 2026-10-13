'use client';

import { useEffect, useState, type FormEvent, type ReactNode } from 'react';
import { Pencil, X } from 'lucide-react';
import api from '@/lib/api';
import { toast } from '@/lib/toast';
import { cn, getDisplayName, formatPhoneNumber } from '@/lib/utils';
import { useT, useI18n } from '@/lib/i18n/client';
import type { TKey } from '@/lib/i18n/types';
import { Avatar, Badge, Button, Field, IconButton, Input, Modal, PanelHeader, type Tone } from '@/components/ui';

// Channel and status enums come from the backend; they stay raw for logic and
// are only ever shown through these labels. Exported so the inbox list and
// header use the same wording as the panel.
export const CHANNEL_TYPE_KEY: Record<string, TKey<'inbox'>> = {
    WHATSAPP_UNOFFICIAL: 'channelType.whatsappWeb',
    WHATSAPP_OFFICIAL: 'channelType.whatsappBusiness',
    INSTAGRAM: 'channelType.instagram',
};

// The 8px channel-type dot (the only place the channel colours are used).
const CHANNEL_DOT: Record<string, string> = {
    WHATSAPP_UNOFFICIAL: 'bg-wa',
    WHATSAPP_OFFICIAL: 'bg-wa',
    INSTAGRAM: 'bg-ig',
};

// Conversation status → badge. HUMAN_TAKEOVER means a person on the team is
// answering instead of the AI, which is the state an owner has to notice.
export const STATUS_BADGE: Record<string, { key: TKey<'inbox'>; tone: Tone }> = {
    OPEN: { key: 'status.open', tone: 'neutral' },
    RESOLVED: { key: 'status.resolved', tone: 'neutral' },
    HUMAN_TAKEOVER: { key: 'status.humanTakeover', tone: 'warning' },
};

interface ContactPanelProps {
    conversation: any;
    onClose: () => void;
    onUpdate?: (updated: any) => void;
    /** pane: the 320px column beside the thread (lg and up). modal: a dialog (phones and tablets). */
    variant?: 'pane' | 'modal';
}

export default function ContactPanel({ conversation, onClose, onUpdate, variant = 'pane' }: ContactPanelProps) {
    const t = useT('inbox');
    const tc = useT('common');
    const { formatDate } = useI18n();
    const [isEditing, setIsEditing] = useState(false);
    const [newName, setNewName] = useState(conversation.contact_name || '');
    const [loading, setLoading] = useState(false);

    useEffect(() => {
        setNewName(conversation.contact_name || '');
        // If name is just the number (not manually renamed yet), auto-trigger edit mode
        if (conversation.contact_name === conversation.external_id || !conversation.contact_name) {
            setIsEditing(true);
        } else {
            setIsEditing(false);
        }
    }, [conversation.id, conversation.contact_name, conversation.external_id]);

    if (!conversation) return null;

    const handleRename = async (e?: FormEvent) => {
        e?.preventDefault();
        if (!newName.trim() || newName === conversation.contact_name) {
            setIsEditing(false);
            return;
        }

        setLoading(true);
        try {
            await api.patch(`/conversations/${conversation.id}`, { contact_name: newName });
            if (onUpdate) {
                onUpdate({ ...conversation, contact_name: newName });
            }
            setIsEditing(false);
        } catch (err) {
            console.error('Failed to rename contact', err);
            toast.error(t('toast.renameFailed'));
        } finally {
            setLoading(false);
        }
    };

    const cancelRename = () => {
        setIsEditing(false);
        setNewName(conversation.contact_name || '');
    };

    const phone = conversation.contact_phone || conversation.external_id;
    const displayName = getDisplayName(conversation.contact_name, phone);
    const unnamed = !conversation.contact_name || conversation.contact_name === conversation.external_id;
    const status = STATUS_BADGE[conversation.status || 'OPEN'];
    const typeLabel = CHANNEL_TYPE_KEY[conversation.channel_type]
        ? t(CHANNEL_TYPE_KEY[conversation.channel_type])
        : t('channelType.other');
    const dot = CHANNEL_DOT[conversation.channel_type];

    const body = (
        <div className={cn(variant === 'pane' && 'p-4')}>
            <div className="border-b pb-4">
                <Avatar name={conversation.contact_name} src={conversation.contact_avatar} size={64} />
                {isEditing ? (
                    <form onSubmit={handleRename} className="mt-3 space-y-3">
                        <Field label={t('contact.nameLabel')} hint={unnamed ? t('contact.nameHint') : undefined}>
                            <Input
                                size="sm"
                                value={newName}
                                onChange={e => setNewName(e.target.value)}
                                placeholder={t('contact.namePlaceholder')}
                                autoComplete="off"
                                autoFocus
                            />
                        </Field>
                        <div className="flex flex-wrap gap-2">
                            <Button size="sm" onClick={cancelRename}>{tc('actions.cancel')}</Button>
                            <Button size="sm" variant="primary" type="submit" loading={loading}>
                                {loading ? t('contact.saving') : t('contact.saveName')}
                            </Button>
                        </div>
                    </form>
                ) : (
                    <div className="mt-3 flex items-start gap-1">
                        <p className="min-w-0 flex-1 break-words pt-1 text-base font-semibold text-ink">{displayName}</p>
                        <IconButton size="sm" aria-label={t('contact.rename')} icon={<Pencil />} onClick={() => setIsEditing(true)} />
                    </div>
                )}
            </div>

            <dl className="space-y-4 pt-4">
                {status && (
                    <DetailRow label={t('contact.status')}>
                        <Badge tone={status.tone}>{t(status.key)}</Badge>
                    </DetailRow>
                )}
                <DetailRow label={t('contact.phone')}>
                    <span className="tabular-nums">{phone ? formatPhoneNumber(phone) : t('contact.unknownPhone')}</span>
                </DetailRow>
                <DetailRow label={t('contact.channel')}>
                    <span className="flex items-center gap-2">
                        {dot && <span aria-hidden className={cn('size-2 shrink-0 rounded-full', dot)} />}
                        <span className="min-w-0 break-words">{conversation.channel_name || typeLabel}</span>
                    </span>
                    {conversation.channel_name && <span className="mt-0.5 block text-xs text-ink-soft">{typeLabel}</span>}
                </DetailRow>
                <DetailRow label={t('contact.lastMessage')}>
                    {/* last_message_at stays null on a chat started from "Start a new chat"
                        until the first message, so say that rather than imply activity. */}
                    {conversation.last_message_at
                        ? formatDate(conversation.last_message_at, { dateStyle: 'medium', timeStyle: 'short' })
                        : t('contact.noMessagesYet')}
                </DetailRow>
            </dl>
        </div>
    );

    if (variant === 'modal') {
        return (
            <Modal open onClose={onClose} title={t('contact.title')}>
                {body}
            </Modal>
        );
    }

    return (
        <aside aria-label={t('contact.title')} className="flex h-full w-80 shrink-0 flex-col border-l bg-surface">
            <PanelHeader
                title={t('contact.title')}
                actions={<IconButton aria-label={tc('actions.close')} icon={<X />} onClick={onClose} />}
            />
            <div className="min-h-0 flex-1 overflow-y-auto">{body}</div>
        </aside>
    );
}

function DetailRow({ label, children }: { label: string; children: ReactNode }) {
    return (
        <div>
            <dt className="text-xs text-ink-soft">{label}</dt>
            <dd className="mt-0.5 text-sm text-ink">{children}</dd>
        </div>
    );
}

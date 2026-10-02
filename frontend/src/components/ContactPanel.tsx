'use client';

import { X, Phone, MessageSquare, Bot, Clock, Hash, Edit2, Check, X as CloseIcon } from 'lucide-react';
import { useState, useEffect } from 'react';
import api from '@/lib/api';
import { cn, getDisplayName, formatPhoneNumber } from '@/lib/utils';
import { useT, useI18n } from '@/lib/i18n/client';
import type { TKey } from '@/lib/i18n/types';

// Channel and status enums come from the backend; they stay raw for logic and
// are only ever shown through these labels. Exported so the inbox header uses
// the same wording as the panel.
export const CHANNEL_TYPE_KEY: Record<string, TKey<'inbox'>> = {
    WHATSAPP_UNOFFICIAL: 'channelType.whatsappWeb',
    WHATSAPP_OFFICIAL: 'channelType.whatsappBusiness',
    INSTAGRAM: 'channelType.instagram',
};

const STATUS_KEY: Record<string, TKey<'inbox'>> = {
    OPEN: 'status.open',
    RESOLVED: 'status.resolved',
    HUMAN_TAKEOVER: 'status.humanTakeover',
};

interface ContactPanelProps {
    conversation: any;
    onClose: () => void;
    onUpdate?: (updated: any) => void;
}

export default function ContactPanel({ conversation, onClose, onUpdate }: ContactPanelProps) {
    const t = useT('inbox');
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

    const handleRename = async () => {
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
        } finally {
            setLoading(false);
        }
    };

    const channelLabel = (type: string) =>
        CHANNEL_TYPE_KEY[type] ? t(CHANNEL_TYPE_KEY[type]) : t('channelType.other');

    const status = conversation.status || 'OPEN';
    const statusLabel = STATUS_KEY[status] ? t(STATUS_KEY[status]) : t('status.unknown');
    const phone = conversation.contact_phone || conversation.external_id;

    const statusColors: Record<string, string> = {
        OPEN: 'bg-green-50 text-green-700 border-green-200',
        RESOLVED: 'bg-surface-muted text-ink-soft border-surface-border',
        HUMAN_TAKEOVER: 'bg-amber-50 text-amber-700 border-amber-200',
    };

    return (
        <div className="w-80 border-l border-surface-border bg-surface flex flex-col h-full animate-slide-in-right flex-shrink-0 shadow-soft">
            {/* Header */}
            <div className="h-20 border-b border-surface-border flex items-center justify-between px-6 bg-surface-muted/50">
                <h3 className="font-bold text-ink tracking-tight">{t('contact.title')}</h3>
                <button
                    onClick={onClose}
                    className="p-2 text-ink-soft hover:text-ink hover:bg-surface-muted rounded-xl transition-all"
                >
                    <X className="w-5 h-5" />
                </button>
            </div>

            {/* Avatar + Name */}
            <div className="flex flex-col items-center py-10 px-6 border-b border-surface-border">
                <div className="w-24 h-24 rounded-3xl bg-brand-500/10 text-brand-600 font-bold flex items-center justify-center text-4xl mb-6 overflow-hidden ring-1 ring-brand-500/20 shadow-soft shadow-brand-500/10">
                    {conversation.contact_avatar ? (
                        <img src={conversation.contact_avatar} alt="" className="w-full h-full object-cover" />
                    ) : (
                        (isEditing ? newName : conversation.contact_name)?.charAt(0).toUpperCase() || '?'
                    )}
                </div>
                
                {isEditing ? (
                    <div className="flex flex-col items-center gap-3 w-full">
                        <input
                            type="text"
                            value={newName}
                            onChange={(e) => setNewName(e.target.value)}
                            className="text-lg font-bold text-ink text-center border-b-2 border-brand-500 focus:outline-none w-full bg-transparent px-2 py-1"
                            autoFocus
                            onKeyDown={(e) => e.key === 'Enter' && handleRename()}
                        />
                        <div className="flex gap-2">
                            <button
                                onClick={handleRename}
                                disabled={loading}
                                className="p-2 bg-brand-600 text-white rounded-xl hover:bg-brand-500 transition-all shadow-lg shadow-brand-500/30"
                            >
                                <Check className="w-4 h-4" />
                            </button>
                            <button
                                onClick={() => { setIsEditing(false); setNewName(conversation.contact_name); }}
                                className="p-2 bg-surface-muted text-ink-soft rounded-xl hover:bg-surface-sunken transition-all"
                            >
                                <CloseIcon className="w-4 h-4" />
                            </button>
                        </div>
                    </div>
                ) : (
                    <div className="group flex items-center gap-2">
                        <h2 className="text-xl font-bold text-ink tracking-tight text-center">
                            {getDisplayName(conversation.contact_name, conversation.contact_phone || conversation.external_id)}
                        </h2>
                        <button
                            onClick={() => setIsEditing(true)}
                            className="p-1.5 text-ink-soft opacity-0 group-hover:opacity-100 hover:text-brand-600 hover:bg-brand-500/10 rounded-lg transition-all"
                        >
                            <Edit2 className="w-4 h-4" />
                        </button>
                    </div>
                )}

                <span className={cn(
                    "mt-4 text-[10px] font-bold uppercase tracking-widest px-3 py-1.5 rounded-lg border",
                    statusColors[conversation.status] || statusColors['OPEN']
                )}>
                    {statusLabel}
                </span>
            </div>

            {/* Details */}
            <div className="flex-1 overflow-y-auto p-8 space-y-8 custom-scrollbar">
                <DetailRow
                    icon={<Phone className="w-4 h-4" />}
                    label={t('contact.phone')}
                    value={phone ? formatPhoneNumber(phone) : t('contact.unknownPhone')}
                />
                <DetailRow
                    icon={<MessageSquare className="w-4 h-4" />}
                    label={t('contact.platform')}
                    value={channelLabel(conversation.channel_type)}
                />
                <DetailRow
                    icon={<Hash className="w-4 h-4" />}
                    label={t('contact.channel')}
                    value={conversation.channel_name || t('contact.primaryChannel')}
                />
                <DetailRow
                    icon={<Clock className="w-4 h-4" />}
                    label={t('contact.lastSeen')}
                    // last_message_at stays null on a chat started from "Start new chat"
                    // until the first message, so say that rather than imply recent activity.
                    value={conversation.last_message_at
                        ? formatDate(conversation.last_message_at, { dateStyle: 'medium', timeStyle: 'short' })
                        : t('contact.noMessagesYet')}
                />
            </div>
        </div>
    );
}

function DetailRow({ icon, label, value }: { icon: React.ReactNode; label: string; value: string }) {
    return (
        <div className="flex items-start gap-4">
            <div className="mt-1 text-brand-600/60">{icon}</div>
            <div className="min-w-0">
                <div className="text-[10px] font-bold text-ink-faint uppercase tracking-[2px] mb-1.5">{label}</div>
                <div className="text-sm text-ink-muted font-bold break-all">{value}</div>
            </div>
        </div>
    );
}

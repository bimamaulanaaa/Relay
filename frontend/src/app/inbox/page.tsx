'use client';

import { useEffect, useRef, useState, useCallback, type FormEvent, type SyntheticEvent } from 'react';
import Link from 'next/link';
import { onAuthStateChanged } from 'firebase/auth';
import { ArrowLeft, Info, Paperclip, Plus, Search, UserX } from 'lucide-react';
import api from '@/lib/api';
import { auth } from '@/lib/firebase';
import { toast } from '@/lib/toast';
import Sidebar from '@/components/Sidebar';
import ContactPanel, { CHANNEL_TYPE_KEY, STATUS_BADGE } from '@/components/ContactPanel';
import {
    Avatar,
    Badge,
    Button,
    ChatBubble,
    ChatComposer,
    ChatDayDivider,
    ChatTyping,
    Checkbox,
    ComposerAttachment,
    EmptyState,
    Field,
    FileButton,
    IconButton,
    Input,
    ListRow,
    Modal,
    Notice,
    PanelHeader,
    Select,
    Skeleton,
    Spinner,
    buttonClasses,
    type DeliveryStatus,
} from '@/components/ui';
import { cn, formatPhoneNumber, getDisplayName } from '@/lib/utils';
import { FormattedText } from '@/lib/formatMessage';
import { useT, useI18n } from '@/lib/i18n/client';
import type { Formatters, TKey, Translator } from '@/lib/i18n/types';

// ───── Date Helpers ─────
const TIME: Intl.DateTimeFormatOptions = { hour: '2-digit', minute: '2-digit' };

function startOfDay(d: Date) {
    return new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime();
}

function formatDateHeader(
    dateStr: string,
    t: Translator<'inbox'>,
    formatDate: Formatters['formatDate'],
): string {
    const d = new Date(dateStr);
    const today = new Date();
    const yesterday = new Date();
    yesterday.setDate(today.getDate() - 1);

    if (d.toDateString() === today.toDateString()) return t('chat.today');
    if (d.toDateString() === yesterday.toDateString()) return t('chat.yesterday');
    return formatDate(d, { weekday: 'long', month: 'short', day: 'numeric' });
}

// Conversation list time, the way WhatsApp shows it: a clock time for today,
// "Kemarin", the weekday within the last week, then the date.
function formatListTime(
    dateStr: string,
    t: Translator<'inbox'>,
    formatDate: Formatters['formatDate'],
): string {
    const d = new Date(dateStr);
    if (Number.isNaN(d.getTime())) return '';
    const now = new Date();
    const days = Math.round((startOfDay(now) - startOfDay(d)) / 86_400_000);
    if (days <= 0) return formatDate(d, TIME);
    if (days === 1) return t('chat.yesterday');
    if (days < 7) return formatDate(d, { weekday: 'long' });
    if (d.getFullYear() === now.getFullYear()) return formatDate(d, { day: 'numeric', month: 'short' });
    return formatDate(d, { day: 'numeric', month: 'short', year: 'numeric' });
}

function shouldShowDateHeader(messages: any[], idx: number): boolean {
    if (idx === 0) return true;
    const currDate = new Date(messages[idx].timestamp).toDateString();
    const prevDate = new Date(messages[idx - 1].timestamp).toDateString();
    return currDate !== prevDate;
}

// One-line preview in the list: WhatsApp markers (*tebal*, _miring_, ~coret~,
// ```kode```) would show as stray symbols, and the AI's image tool stores
// "[image] caption" as the last message. A chat started from "Mulai
// percakapan baru" has no message yet (no text and no time).
function previewText(conv: any, t: Translator<'inbox'>): string {
    const last: string | null | undefined = conv.last_message;
    if (!last) return conv.last_message_at ? t('list.attachment') : t('list.noMessages');
    if (last.startsWith('[image]')) {
        const caption = last.slice('[image]'.length).trim();
        return caption ? t('list.photoCaption', { caption }) : t('list.photo');
    }
    return last
        .replace(/```/g, '')
        .replace(/(^|[\s(])([*_~])(\S|\S[^\n]*?\S)\2(?=[\s.,!?:;)]|$)/g, '$1$3');
}

// Delivery ticks come only from the message's own `status` column. The backend
// stores SENT once WhatsApp accepted an outgoing message; anything it doesn't
// report gets no tick at all.
const STATUS_DELIVERY: Record<string, DeliveryStatus> = {
    SENT: 'sent',
    DELIVERED: 'delivered',
    READ: 'read',
    FAILED: 'failed',
};
const DELIVERY_KEY: Record<DeliveryStatus, TKey<'inbox'>> = {
    sending: 'chat.delivery.sending',
    sent: 'chat.delivery.sent',
    delivered: 'chat.delivery.delivered',
    read: 'chat.delivery.read',
    failed: 'chat.delivery.failed',
};

const mediaSrc = (url: string) => (url.startsWith('http') ? url : `${process.env.NEXT_PUBLIC_API_URL}${url}`);

// The contact pane sits beside the thread from lg (1024px); below that it opens as a dialog.
function useMediaQuery(query: string) {
    const [matches, setMatches] = useState(false);
    useEffect(() => {
        const mql = window.matchMedia(query);
        const update = () => setMatches(mql.matches);
        update();
        mql.addEventListener('change', update);
        return () => mql.removeEventListener('change', update);
    }, [query]);
    return matches;
}

export default function Inbox() {
    const t = useT('inbox');
    const tc = useT('common');
    const tn = useT('nav');
    const { formatDate, formatNumber } = useI18n();
    const isLg = useMediaQuery('(min-width: 1024px)');
    const [conversations, setConversations] = useState<any[]>([]);
    const [channels, setChannels] = useState<any[]>([]);
    const [channelsLoaded, setChannelsLoaded] = useState(false);
    const [selectedChannel, setSelectedChannel] = useState<string>('');
    const [activeConv, setActiveConv] = useState<any | null>(null);
    const activeConvRef = useRef<any | null>(null);
    const [messages, setMessages] = useState<any[]>([]);
    const [searchQuery, setSearchQuery] = useState('');
    const [showContactPanel, setShowContactPanel] = useState(false);
    const [typingConvId, setTypingConvId] = useState<string | null>(null);
    const [typingAgent, setTypingAgent] = useState<string>('');
    const [showNewChatModal, setShowNewChatModal] = useState(false);
    const [showSettingsModal, setShowSettingsModal] = useState(false);
    const [contacts, setContacts] = useState<any[]>([]);
    const [contactsStatus, setContactsStatus] = useState<'loading' | 'ready' | 'error'>('loading');
    // Excluded numbers: stored as a Set keyed by raw phone digits (no @s.whatsapp.net suffix).
    const [excludedSet, setExcludedSet] = useState<Set<string>>(new Set());
    const [settingsContacts, setSettingsContacts] = useState<any[]>([]);
    const [settingsSearch, setSettingsSearch] = useState('');
    const [savingSettings, setSavingSettings] = useState(false);

    useEffect(() => {
        activeConvRef.current = activeConv;
    }, [activeConv]);

    // ───── Open conversation in the URL (?c=) ─────
    // On phones the thread replaces the list, so the back gesture must return
    // to the list instead of leaving the inbox. Opening from the list adds a
    // history entry; switching between conversations replaces it.
    const conversationsRef = useRef<any[]>([]);
    const pushedConvRef = useRef(false);
    const deepLinkCheckedRef = useRef(false);

    const setUrlConversation = (id: string | null, mode: 'push' | 'replace') => {
        const url = new URL(window.location.href);
        if (id) url.searchParams.set('c', id);
        else url.searchParams.delete('c');
        if (url.href === window.location.href) return false;
        if (mode === 'push') window.history.pushState(null, '', url);
        else window.history.replaceState(null, '', url);
        return true;
    };

    const openConversation = (conv: any) => {
        const fromList = !activeConvRef.current;
        setActiveConv(conv);
        if (setUrlConversation(conv.id, fromList ? 'push' : 'replace') && fromList) pushedConvRef.current = true;
    };

    const closeConversation = () => {
        if (pushedConvRef.current) {
            window.history.back(); // the popstate handler below clears the thread
            return;
        }
        setActiveConv(null);
        setUrlConversation(null, 'replace');
    };

    useEffect(() => {
        const onPopState = () => {
            const id = new URLSearchParams(window.location.search).get('c');
            if (!id) {
                pushedConvRef.current = false;
                setActiveConv(null);
                return;
            }
            const conv = conversationsRef.current.find(c => c.id === id);
            if (conv) {
                pushedConvRef.current = true;
                setActiveConv(conv);
            }
        };
        window.addEventListener('popstate', onPopState);
        return () => window.removeEventListener('popstate', onPopState);
    }, []);

    const [replyText, setReplyText] = useState('');
    const [isUploading, setIsUploading] = useState(false);
    const [pendingMedia, setPendingMedia] = useState<{ url: string, type: string, file: File } | null>(null);
    // The skeleton is for the first load only; later refetches (search, channel
    // switch, socket reconnect) keep the current list on screen.
    const [hasLoaded, setHasLoaded] = useState(false);
    const [loadError, setLoadError] = useState(false);
    const socketRef = useRef<WebSocket | null>(null);
    const reconnectAttemptRef = useRef(0);
    const reconnectTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
    const messagesEndRef = useRef<HTMLDivElement>(null);
    const threadRef = useRef<HTMLDivElement>(null);
    const scrolledConvRef = useRef<string | null>(null);

    // ───── WebSocket with Auto-Reconnect ─────
    // Firebase ID tokens live ~1h. Browsers can't send Authorization headers
    // on the WebSocket handshake, so we pass a freshly-issued token in the
    // query string. The auto-reconnect below re-runs initSocket() and grabs
    // a new token, so an expired token just triggers a silent reconnect.
    const initSocket = useCallback(async () => {
        const user = auth.currentUser;
        if (!user) return;
        let token: string;
        try {
            token = await user.getIdToken();
        } catch {
            return;
        }

        // Clean up existing
        if (socketRef.current) {
            socketRef.current.onclose = null;
            socketRef.current.close();
        }

        const socketUrl = process.env.NEXT_PUBLIC_SOCKET_URL || 'ws://localhost:3000/ws';
        const socket = new WebSocket(`${socketUrl}?token=${token}`);

        socket.onopen = () => {
            reconnectAttemptRef.current = 0;
            // Catch up on missed messages
            fetchConversations();
            if (activeConvRef.current) {
                loadMessages(activeConvRef.current.id);
            }
        };

        socket.onmessage = (event) => {
            try {
                const data = JSON.parse(event.data);

                if (data.type === 'typing') {
                    setTypingConvId(data.conversation_id);
                    setTypingAgent(data.agent_name || 'AI');
                    // Auto-clear after 30 seconds
                    setTimeout(() => {
                        setTypingConvId(prev => prev === data.conversation_id ? null : prev);
                    }, 30000);
                    return;
                }

                if (data.type === 'new_message') {
                    // Clear typing indicator
                    setTypingConvId(prev => prev === data.conversation_id ? null : prev);

                    const currentActiveConv = activeConvRef.current;
                    const isRead = currentActiveConv?.id === data.conversation_id;

                    setConversations(prev => {
                        const idx = prev.findIndex(c => c.id === data.conversation_id);
                        if (idx !== -1) {
                            const updated = [...prev];
                            updated[idx] = {
                                ...updated[idx],
                                last_message: data.content,
                                last_message_at: new Date().toISOString(),
                                // Only customer messages are unread; our own replies
                                // (now announced too) must not bump the badge.
                                unread_count: isRead ? 0 : (updated[idx].unread_count || 0) + (data.direction === 'OUTBOUND' ? 0 : 1)
                            };
                            return updated.sort((a, b) => new Date(b.last_message_at).getTime() - new Date(a.last_message_at).getTime());
                        } else {
                            fetchConversations();
                            return prev;
                        }
                    });

                    if (isRead) {
                        setMessages(prev => {
                            if (prev.some(m => m.id && m.id === data.message_id)) return prev;
                            return [...prev, {
                                id: data.message_id,
                                direction: data.direction || 'INBOUND',
                                content: data.content,
                                timestamp: new Date().toISOString(),
                                msg_type: data.msg_type || 'TEXT',
                                media_url: data.media_url || null
                            }];
                        });
                    }
                }
            } catch (err) {
                console.error('WS parse error', err);
            }
        };

        socket.onclose = () => {
            const attempt = reconnectAttemptRef.current;
            const delay = Math.min(1000 * Math.pow(2, attempt), 30000); // Max 30s
            reconnectAttemptRef.current = attempt + 1;
            reconnectTimerRef.current = setTimeout(() => {
                initSocket();
            }, delay);
        };

        socketRef.current = socket;
    }, []);

    useEffect(() => {
        fetchConversations();
        fetchChannels();
        // Wait for Firebase to rehydrate the persisted user before opening
        // the socket — on a fresh page load `auth.currentUser` can be null
        // for a moment even though the user IS signed in. Subscribing to
        // onAuthStateChanged fires as soon as that resolves.
        const unsub = onAuthStateChanged(auth, user => {
            if (user) initSocket();
        });
        return () => {
            unsub();
            if (reconnectTimerRef.current) clearTimeout(reconnectTimerRef.current);
            if (socketRef.current) {
                socketRef.current.onclose = null;
                socketRef.current.close();
            }
        };
    }, [initSocket]);

    useEffect(() => {
        fetchConversations();
    }, [selectedChannel]);

    // Debounced search
    useEffect(() => {
        const timer = setTimeout(() => {
            fetchConversations();
        }, 300);
        return () => clearTimeout(timer);
    }, [searchQuery]);

    useEffect(() => {
        conversationsRef.current = conversations;
    }, [conversations]);

    // A link to /inbox?c=<id> opens that conversation once the list has loaded.
    useEffect(() => {
        if (!hasLoaded || loadError || deepLinkCheckedRef.current) return;
        deepLinkCheckedRef.current = true;
        const id = new URLSearchParams(window.location.search).get('c');
        if (!id || activeConvRef.current) return;
        const conv = conversations.find(c => c.id === id);
        if (conv) setActiveConv(conv);
        else setUrlConversation(null, 'replace');
    }, [hasLoaded, loadError]);

    useEffect(() => {
        if (activeConv) {
            loadMessages(activeConv.id);
        }
    }, [activeConv?.id]);

    // Opening a conversation jumps straight to the latest message; messages
    // that arrive while it is open scroll in smoothly.
    useEffect(() => {
        const convId = activeConvRef.current?.id ?? null;
        const opened = scrolledConvRef.current !== convId;
        scrolledConvRef.current = convId;
        messagesEndRef.current?.scrollIntoView({ behavior: opened ? 'auto' : 'smooth' });
    }, [messages]);

    // Photos and videos get their height only once loaded, which pushes the
    // latest message out of view. Follow them while the reader is at the end.
    const handleMediaLoad = (e: SyntheticEvent<HTMLElement>) => {
        const el = threadRef.current;
        if (!el) return;
        const grown = e.currentTarget.offsetHeight;
        if (el.scrollHeight - el.scrollTop - el.clientHeight <= grown + 120) {
            messagesEndRef.current?.scrollIntoView();
        }
    };

    const fetchConversations = async () => {
        try {
            const params: any = {};
            if (selectedChannel) params.channel_id = selectedChannel;
            if (searchQuery.trim()) params.search = searchQuery.trim();
            const res = await api.get('/conversations', { params });
            setConversations(res.data || []);
            setLoadError(false);
        } catch (err) {
            console.error(err);
            setLoadError(true);
        } finally {
            setHasLoaded(true);
        }
    };

    const fetchChannels = async () => {
        try {
            const res = await api.get('/tenants/');
            setChannels(res.data || []);
        } catch (err) {
            console.error(err);
        } finally {
            setChannelsLoaded(true);
        }
    };

    const loadMessages = async (id: string) => {
        try {
            const res = await api.get(`/conversations/${id}`);
            setMessages(res.data.messages || []);
            setConversations(prev => prev.map(c => c.id === id ? { ...c, unread_count: 0 } : c));
        } catch (error) {
            console.error(error);
        }
    };

    const handleOpenSettings = async () => {
        if (!selectedChannel) {
            toast.info(t('toast.selectChannelFirst'));
            return;
        }
        try {
            // Pull the channel config and the synced conversations for this channel
            // in parallel — conversations come from the WA history sync, so the
            // user can just check boxes instead of typing numbers.
            const [cfgRes, convRes] = await Promise.all([
                api.get(`/tenants/channels/${selectedChannel}/config`),
                api.get('/conversations', { params: { channel_id: selectedChannel } }),
            ]);
            const cfg = cfgRes.data || {};
            const exList: string[] = cfg.excluded_numbers || [];
            setExcludedSet(new Set(exList.map(n => n.toString())));
            setSettingsContacts(convRes.data || []);
            setSettingsSearch('');
            setShowSettingsModal(true);
        } catch (err) {
            console.error(err);
            toast.error(t('toast.settingsLoadFailed'));
        }
    };

    const toggleExcluded = (phone: string) => {
        setExcludedSet(prev => {
            const next = new Set(prev);
            if (next.has(phone)) next.delete(phone);
            else next.add(phone);
            return next;
        });
    };

    const handleSaveSettings = async () => {
        setSavingSettings(true);
        try {
            const list = Array.from(excludedSet);
            await api.put(`/tenants/channels/${selectedChannel}/config`, { excluded_numbers: list });
            setShowSettingsModal(false);
            toast.success(t('toast.settingsSaved'));
        } catch (err) {
            console.error(err);
            toast.error(t('toast.settingsSaveFailed'));
        } finally {
            setSavingSettings(false);
        }
    };

    const handleOpenNewChat = async () => {
        const channel = channels.find(c => c.type.startsWith('WHATSAPP') && (selectedChannel ? c.id === selectedChannel : true));
        if (!channel || !channel.device_id) {
            toast.info(t('toast.needWhatsAppChannel'));
            return;
        }
        setShowNewChatModal(true);
        setContactsStatus('loading');
        try {
            const res = await api.get(`/channels/whatsapp/contacts?device_id=${channel.device_id}`);
            setContacts(res.data.contacts || []);
            setContactsStatus('ready');
        } catch (err) {
            console.error('Failed to load contacts', err);
            setContactsStatus('error');
        }
    };

    const handleStartManual = async (e: FormEvent<HTMLFormElement>) => {
        e.preventDefault();
        const form = e.currentTarget;
        const num = (form.elements.namedItem('phone') as HTMLInputElement).value;
        if (!num) return;
        try {
            const channel = channels.find(c => c.type.startsWith('WHATSAPP') && (selectedChannel ? c.id === selectedChannel : true));
            if (!channel) return;
            await api.post(`/conversations/start`, { phone: num, channel_id: channel.id });
            fetchConversations();
            setShowNewChatModal(false);
        } catch (err) {
            toast.info(t('toast.startChatCheckNumber', { phone: num }));
        }
    };

    const handleStartWithContact = async (contact: any) => {
        const phone = contact.JID.split('@')[0];
        try {
            const channel = channels.find(c => c.type.startsWith('WHATSAPP') && (selectedChannel ? c.id === selectedChannel : true));
            if (!channel) return;
            await api.post(`/conversations/start`, {
                phone: phone,
                channel_id: channel.id,
                name: contact.FullName || contact.PushName || phone
            });
            fetchConversations();
            setShowNewChatModal(false);
        } catch (err) {
            toast.error(t('toast.startChatFailed', { phone }));
        }
    };

    const handleFileSelect = (files: FileList) => {
        const file = files[0];
        if (!file) return;

        const type = file.type.startsWith('image/') ? 'IMAGE' : file.type.startsWith('video/') ? 'VIDEO' : 'FILE';
        const url = URL.createObjectURL(file);
        setPendingMedia({ url, type, file });
    };

    // The draft and the attachment stay in the composer until the backend
    // confirms the send. On failure they are still there to retry.
    const handleSend = async () => {
        if ((!replyText.trim() && !pendingMedia) || !activeConv) return;

        const text = replyText;
        const media = pendingMedia;
        const conv = activeConv;
        setIsUploading(true);

        try {
            let mediaUrl = '';
            let msgType = 'TEXT';

            if (media) {
                const formData = new FormData();
                formData.append('file', media.file);
                const uploadRes = await api.post('/conversations/upload', formData);
                mediaUrl = uploadRes.data.url;
                msgType = media.type;
            }

            const sendRes = await api.post<{ message_id?: string }>(`/conversations/${conv.id}/messages`, {
                content: text,
                msg_type: msgType,
                media_url: mediaUrl
            });

            // The backend saves this row as SENT once WhatsApp accepted it, and
            // also announces it over the websocket. Carry the stored row's id so
            // whichever of the two arrives second is recognised as the same
            // message instead of drawing a second bubble.
            const newMsg = {
                id: sendRes.data?.message_id,
                direction: 'OUTBOUND',
                content: text,
                timestamp: new Date().toISOString(),
                msg_type: msgType,
                media_url: mediaUrl,
                status: 'SENT',
            };

            // Clear only what was sent: if the user kept typing, keep that.
            setReplyText(prev => (prev === text ? '' : prev));
            setPendingMedia(prev => (prev === media ? null : prev));
            setMessages(prev => (newMsg.id && prev.some(m => m.id === newMsg.id) ? prev : [...prev, newMsg]));
            setConversations(prev => prev.map(c =>
                c.id === conv.id ? { ...c, last_message: text || (msgType === 'IMAGE' ? t('list.photo') : t('list.video')), last_message_at: newMsg.timestamp } : c
            ));
        } catch (err) {
            console.error('Failed to send', err);
            toast.error(t('toast.sendFailed'));
        } finally {
            setIsUploading(false);
        }
    };

    const channelLabel = (conv: any) =>
        conv.channel_name || (CHANNEL_TYPE_KEY[conv.channel_type] ? t(CHANNEL_TYPE_KEY[conv.channel_type]) : t('channelType.other'));

    // The list and header show a status only when it differs from the usual
    // open chat: handled by the team (warning) or resolved.
    const statusBadge = (conv: any) => {
        if (conv.status !== 'HUMAN_TAKEOVER' && conv.status !== 'RESOLVED') return null;
        const s = STATUS_BADGE[conv.status];
        return <Badge tone={s.tone}>{t(s.key)}</Badge>;
    };

    const query = searchQuery.trim();

    // ───── Conversation list body ─────
    let listBody;
    if (!hasLoaded) {
        listBody = (
            <div aria-busy="true" className="divide-y">
                <span className="sr-only">{t('list.loading')}</span>
                {[0, 1, 2, 3, 4, 5].map(i => (
                    <div key={i} className="flex items-center gap-3 px-4 py-3">
                        <Skeleton shape="circle" className="size-10" />
                        <div className="flex-1 space-y-2">
                            <Skeleton className="w-32" />
                            <Skeleton className="w-48" />
                        </div>
                    </div>
                ))}
            </div>
        );
    } else if (loadError && conversations.length === 0) {
        listBody = (
            <div className="p-4">
                <Notice tone="danger" role="alert" action={<Button size="sm" onClick={fetchConversations}>{tc('actions.retry')}</Button>}>
                    {t('list.loadError')}
                </Notice>
            </div>
        );
    } else if (conversations.length === 0) {
        if (query) {
            listBody = (
                <div className="space-y-2 px-4 py-6">
                    <p className="text-sm text-ink-soft">{t('list.noResults', { query })}</p>
                    <Button size="sm" onClick={() => setSearchQuery('')}>{t('list.clearSearch')}</Button>
                </div>
            );
        } else if (selectedChannel) {
            listBody = (
                <div className="space-y-2 px-4 py-6">
                    <p className="text-sm text-ink-soft">{t('list.emptyChannel')}</p>
                    <Button size="sm" onClick={() => setSelectedChannel('')}>{t('list.showAllChannels')}</Button>
                </div>
            );
        } else {
            const noChannel = channelsLoaded && channels.length === 0;
            listBody = (
                <EmptyState
                    action={
                        !channelsLoaded ? undefined : noChannel ? (
                            <Link href="/channels" className={buttonClasses({ variant: 'primary' })}>{t('list.connectCta')}</Link>
                        ) : (
                            <Button leadingIcon={<Plus />} onClick={handleOpenNewChat}>{t('header.newChat')}</Button>
                        )
                    }
                >
                    {noChannel || !channelsLoaded ? t('list.empty') : t('list.emptyConnected')}
                </EmptyState>
            );
        }
    } else {
        listBody = (
            <ul className="divide-y border-b">
                {conversations.map(conv => {
                    const phone = conv.contact_phone || conv.external_id;
                    const typing = typingConvId === conv.id;
                    const unread = conv.unread_count > 0;
                    const badge = statusBadge(conv);
                    return (
                        <li key={conv.id}>
                            <ListRow
                                leading={<Avatar name={conv.contact_name} src={conv.contact_avatar} />}
                                title={
                                    badge ? (
                                        // The handling badge sits next to the name, so the
                                        // message preview keeps the full line.
                                        <span className="flex min-w-0 items-center gap-2">
                                            <span className="truncate">{getDisplayName(conv.contact_name, phone)}</span>
                                            {badge}
                                        </span>
                                    ) : getDisplayName(conv.contact_name, phone)
                                }
                                meta={conv.last_message_at ? formatListTime(conv.last_message_at, t, formatDate) : undefined}
                                description={
                                    <span className="flex items-center gap-2">
                                        <span className={cn('min-w-0 flex-1 truncate', typing && 'text-brand')}>
                                            {typing ? t('chat.typing', { name: typingAgent }) : previewText(conv, t)}
                                        </span>
                                        {unread && (
                                            <Badge tone="primary">
                                                <span aria-hidden>{formatNumber(conv.unread_count)}</span>
                                                <span className="sr-only">{t('list.unread', { count: formatNumber(conv.unread_count) })}</span>
                                            </Badge>
                                        )}
                                    </span>
                                }
                                emphasized={unread}
                                selected={activeConv?.id === conv.id}
                                onClick={() => openConversation(conv)}
                            />
                        </li>
                    );
                })}
            </ul>
        );
    }

    // ───── Thread ─────
    const renderThread = () => {
        const items = messages.map((msg, idx) => {
            const isOut = msg.direction === 'OUTBOUND';
            const newDay = shouldShowDateHeader(messages, idx);
            const prev = messages[idx - 1];
            const next = messages[idx + 1];
            // A run = consecutive messages from one side on one day: 4px apart, 16px between runs.
            const startsRun = newDay || !prev || prev.direction !== msg.direction;
            const nextInRun = !!next && next.direction === msg.direction && !shouldShowDateHeader(messages, idx + 1);
            const time = formatDate(msg.timestamp, TIME);
            // Within a run, a time is shown once per minute (on the last bubble of that minute).
            const showTime = !(nextInRun && formatDate(next.timestamp, TIME) === time);

            const statusKey = typeof msg.status === 'string' ? msg.status.toUpperCase() : '';
            const delivery: DeliveryStatus | undefined = isOut ? STATUS_DELIVERY[statusKey] : undefined;

            const media = msg.media_url && msg.msg_type === 'IMAGE'
                // eslint-disable-next-line @next/next/no-img-element
                ? <img src={mediaSrc(msg.media_url)} alt={t('chat.mediaAlt')} onLoad={handleMediaLoad} />
                : msg.media_url && msg.msg_type === 'VIDEO'
                    ? <video src={mediaSrc(msg.media_url)} controls onLoadedMetadata={handleMediaLoad} />
                    : undefined;

            return (
                <div key={msg.id || idx} className={cn(idx === 0 ? '' : startsRun ? 'mt-4' : 'mt-1')}>
                    {newDay && <ChatDayDivider label={formatDateHeader(msg.timestamp, t, formatDate)} className="mb-3" />}
                    <ChatBubble
                        direction={isOut ? 'out' : 'in'}
                        time={showTime ? time : undefined}
                        delivery={delivery && (showTime || delivery === 'failed') ? { status: delivery, label: t(DELIVERY_KEY[delivery]) } : undefined}
                        media={media}
                        mediaUnavailableLabel={t(msg.msg_type === 'VIDEO' ? 'chat.videoUnavailable' : 'chat.photoUnavailable')}
                    >
                        {msg.content ? <FormattedText syntax="whatsapp" text={msg.content} /> : undefined}
                    </ChatBubble>
                </div>
            );
        });
        return items;
    };

    const pendingSize = pendingMedia
        ? formatNumber(pendingMedia.file.size / 1024 / 1024, { minimumFractionDigits: 2, maximumFractionDigits: 2 })
        : '';

    return (
        <div className="flex h-screen bg-surface-muted text-ink">
            <Sidebar />

            {/* ───── Conversation list ───── */}
            {/* Phones: full width until a conversation opens, then the thread replaces it. */}
            <section
                className={cn(
                    'min-w-0 flex-1 flex-col bg-surface md:w-80 md:flex-none md:shrink-0 md:border-r',
                    activeConv ? 'hidden md:flex' : 'flex',
                )}
            >
                <PanelHeader
                    as="h1"
                    title={tn('inbox')}
                    actions={
                        <>
                            <IconButton aria-label={t('header.excluded')} icon={<UserX />} onClick={handleOpenSettings} />
                            <IconButton aria-label={t('header.newChat')} icon={<Plus />} onClick={handleOpenNewChat} />
                        </>
                    }
                />
                <div className="space-y-2 border-b p-4">
                    <Select
                        size="sm"
                        aria-label={t('header.channelFilter')}
                        value={selectedChannel}
                        onChange={(e) => setSelectedChannel(e.target.value)}
                    >
                        <option value="">{t('header.allChannels')}</option>
                        {channels.map(chan => (
                            <option key={chan.id} value={chan.id}>{chan.name}</option>
                        ))}
                    </Select>
                    <Input
                        size="sm"
                        leadingIcon={<Search />}
                        aria-label={t('header.searchLabel')}
                        placeholder={t('header.searchPlaceholder')}
                        value={searchQuery}
                        onChange={(e) => setSearchQuery(e.target.value)}
                    />
                </div>
                {/* relative: keeps the sr-only text in rows inside this scroll box (absolutely
                    positioned without a positioned ancestor, it would stretch the page). */}
                <div className="relative min-h-0 flex-1 overflow-y-auto">{listBody}</div>
            </section>

            {/* ───── Thread ───── */}
            {activeConv ? (
                <section className="flex min-w-0 flex-1 flex-col bg-surface-muted">
                    <PanelHeader
                        leading={
                            <>
                                <IconButton
                                    aria-label={tc('actions.back')}
                                    icon={<ArrowLeft />}
                                    onClick={closeConversation}
                                    className="-ml-2 md:hidden"
                                />
                                <Avatar name={activeConv.contact_name} src={activeConv.contact_avatar} size={32} />
                            </>
                        }
                        title={getDisplayName(activeConv.contact_name, activeConv.contact_phone || activeConv.external_id)}
                        // The handling badge goes on the second line so it never squeezes the name on a phone.
                        subtitle={
                            <span className="flex min-w-0 items-center gap-2">
                                <span className="truncate">{channelLabel(activeConv)}</span>
                                {statusBadge(activeConv)}
                            </span>
                        }
                        actions={
                            <IconButton
                                aria-label={t('chat.contactInfo')}
                                icon={<Info />}
                                pressed={showContactPanel}
                                onClick={() => setShowContactPanel(!showContactPanel)}
                            />
                        }
                    />

                    {/* Messages sit at the bottom, next to the composer, until they fill the pane. */}
                    <div ref={threadRef} className="relative flex min-h-0 flex-1 flex-col overflow-y-auto px-4 py-4 sm:px-6">
                        <div className="mt-auto">
                            {renderThread()}
                            {/* The AI is writing a reply, so it waits on the outgoing side. */}
                            {typingConvId === activeConv.id && (
                                <ChatTyping label={t('chat.typing', { name: typingAgent })} className="mt-4 justify-end" />
                            )}
                            <div ref={messagesEndRef} />
                        </div>
                    </div>

                    <div className="border-t bg-surface p-3">
                        <ChatComposer
                            value={replyText}
                            onValueChange={setReplyText}
                            onSend={handleSend}
                            aria-label={t('composer.label')}
                            placeholder={t('composer.placeholder')}
                            sendLabel={t('composer.send')}
                            attach={
                                <FileButton
                                    iconOnly
                                    variant="ghost"
                                    aria-label={t('composer.attach')}
                                    leadingIcon={<Paperclip />}
                                    accept="image/*,video/*"
                                    onFiles={handleFileSelect}
                                    disabled={isUploading}
                                />
                            }
                            attachments={pendingMedia && (
                                <ComposerAttachment
                                    kind={pendingMedia.type === 'IMAGE' ? 'image' : pendingMedia.type === 'VIDEO' ? 'video' : 'file'}
                                    previewSrc={pendingMedia.url}
                                    name={pendingMedia.file.name}
                                    meta={t('composer.fileSize', { size: pendingSize })}
                                    removeLabel={t('composer.removeAttachment', { name: pendingMedia.file.name })}
                                    onRemove={() => setPendingMedia(null)}
                                />
                            )}
                            sending={isUploading}
                            hint={isUploading && pendingMedia ? t('composer.uploading') : undefined}
                        />
                    </div>
                </section>
            ) : (
                <section className="hidden min-w-0 flex-1 items-center justify-center bg-surface-muted md:flex">
                    {/* Only point at the list when it has something to pick. */}
                    {hasLoaded && conversations.length > 0 && <EmptyState>{t('chat.selectPrompt')}</EmptyState>}
                </section>
            )}

            {/* ───── Contact info: a pane from lg, a dialog below ───── */}
            {showContactPanel && activeConv && (
                <ContactPanel
                    variant={isLg ? 'pane' : 'modal'}
                    conversation={activeConv}
                    onUpdate={(updated) => {
                        setActiveConv(updated);
                        setConversations(prev => prev.map(c => c.id === updated.id ? { ...c, ...updated } : c));
                    }}
                    onClose={() => setShowContactPanel(false)}
                />
            )}

            {/* ───── Ignored contacts ───── */}
            {showSettingsModal && (() => {
                const search = settingsSearch.trim().toLowerCase();
                const visibleContacts = search
                    ? settingsContacts.filter(c => {
                        const name = (c.contact_name || '').toLowerCase();
                        const phone = (c.contact_phone || c.external_id || '').toLowerCase();
                        return name.includes(search) || phone.includes(search);
                      })
                    : settingsContacts;

                const checkedCount = excludedSet.size;

                // Phone numbers for currently visible contacts — used by select-all.
                const visiblePhones = visibleContacts
                    .map(c => c.contact_phone || c.external_id)
                    .filter(Boolean) as string[];
                const visibleCheckedCount = visiblePhones.filter(p => excludedSet.has(p)).length;
                const allVisibleChecked = visiblePhones.length > 0 && visibleCheckedCount === visiblePhones.length;
                const someVisibleChecked = visibleCheckedCount > 0 && !allVisibleChecked;

                const toggleSelectAllVisible = () => {
                    setExcludedSet(prev => {
                        const next = new Set(prev);
                        if (allVisibleChecked) {
                            visiblePhones.forEach(p => next.delete(p));
                        } else {
                            visiblePhones.forEach(p => next.add(p));
                        }
                        return next;
                    });
                };

                return (
                    <Modal
                        open
                        onClose={() => setShowSettingsModal(false)}
                        dismissible={!savingSettings}
                        title={t('excluded.title')}
                        description={t('excluded.description')}
                        footer={
                            <>
                                <Button onClick={() => setShowSettingsModal(false)} disabled={savingSettings}>{tc('actions.cancel')}</Button>
                                <Button variant="primary" loading={savingSettings} onClick={handleSaveSettings}>
                                    {savingSettings ? t('excluded.saving') : t('excluded.save')}
                                </Button>
                            </>
                        }
                    >
                        <div className="sticky -top-4 z-10 -mx-5 -mt-4 space-y-3 border-b bg-surface px-5 pb-3 pt-4">
                            <Input
                                size="sm"
                                leadingIcon={<Search />}
                                aria-label={t('excluded.searchLabel')}
                                placeholder={t('excluded.searchPlaceholder')}
                                value={settingsSearch}
                                onChange={e => setSettingsSearch(e.target.value)}
                            />
                            {settingsContacts.length > 0 && visibleContacts.length > 0 && (
                                <div className="flex items-center justify-between gap-3">
                                    <Checkbox
                                        checked={allVisibleChecked}
                                        indeterminate={someVisibleChecked}
                                        onChange={toggleSelectAllVisible}
                                        label={allVisibleChecked
                                            ? t('excluded.deselectAll', { total: visiblePhones.length })
                                            : someVisibleChecked
                                                ? t('excluded.selectAllPartial', { checked: visibleCheckedCount, total: visiblePhones.length })
                                                : t('excluded.selectAll', { total: visiblePhones.length })}
                                    />
                                    {checkedCount > 0 && (
                                        <span className="shrink-0 text-xs tabular-nums text-ink-soft">{t('excluded.selected', { count: checkedCount })}</span>
                                    )}
                                </div>
                            )}
                        </div>

                        {settingsContacts.length === 0 ? (
                            <p className="py-6 text-sm text-ink-soft">{t('excluded.noConversations')}</p>
                        ) : visibleContacts.length === 0 ? (
                            <p className="py-6 text-sm text-ink-soft">{t('excluded.noMatches')}</p>
                        ) : (
                            <ul className="divide-y">
                                {visibleContacts.map(c => {
                                    const phone = c.contact_phone || c.external_id;
                                    if (!phone) return null;
                                    const display = getDisplayName(c.contact_name, phone);
                                    const number = formatPhoneNumber(phone);
                                    return (
                                        <li key={c.id || phone} className="py-3">
                                            <Checkbox
                                                checked={excludedSet.has(phone)}
                                                onChange={() => toggleExcluded(phone)}
                                                label={display}
                                                description={display === number ? undefined : number}
                                            />
                                        </li>
                                    );
                                })}
                            </ul>
                        )}
                    </Modal>
                );
            })()}

            {/* ───── New chat ───── */}
            <Modal open={showNewChatModal} onClose={() => setShowNewChatModal(false)} title={t('newChat.title')}>
                <form onSubmit={handleStartManual} className="space-y-3">
                    <Field label={t('newChat.numberLabel')} hint={t('newChat.numberHint')}>
                        <Input name="phone" inputMode="tel" autoComplete="off" placeholder={t('newChat.phonePlaceholder')} />
                    </Field>
                    <Button type="submit" variant="primary">{t('newChat.start')}</Button>
                </form>

                {/* Rules run edge to edge, like the dialog's own header and footer lines. */}
                <div className="-mx-5 mt-6 border-t px-5 pt-4">
                    <h3 className="text-sm font-medium text-ink">{t('newChat.contactsTitle')}</h3>
                    {contactsStatus === 'loading' ? (
                        <Spinner label={t('newChat.loadingContacts')} className="mt-3" />
                    ) : contactsStatus === 'error' ? (
                        <p className="mt-2 text-sm text-ink-soft">{t('newChat.contactsError')}</p>
                    ) : contacts.filter(c => c.JID).length === 0 ? (
                        <p className="mt-2 text-sm text-ink-soft">{t('newChat.noContacts')}</p>
                    ) : (
                        <ul className="-mx-5 mt-2 divide-y">
                            {contacts.map((contact, idx) => {
                                if (!contact.JID) return null;
                                const name = contact.FullName || contact.PushName;
                                const number = formatPhoneNumber(contact.JID.split('@')[0]);
                                return (
                                    <li key={idx}>
                                        <ListRow
                                            leading={<Avatar name={name} size={32} />}
                                            title={name || number}
                                            description={name ? number : undefined}
                                            onClick={() => handleStartWithContact(contact)}
                                        />
                                    </li>
                                );
                            })}
                        </ul>
                    )}
                </div>
            </Modal>
        </div>
    );
}

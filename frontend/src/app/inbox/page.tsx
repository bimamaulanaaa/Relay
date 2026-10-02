'use client';

import { useEffect, useRef, useState, useCallback } from 'react';
import api from '@/lib/api';
import { auth } from '@/lib/firebase';
import { onAuthStateChanged } from 'firebase/auth';
import { toast, confirmDialog } from '@/lib/toast';
import Sidebar from '@/components/Sidebar';
import ContactPanel, { CHANNEL_TYPE_KEY } from '@/components/ContactPanel';
import { Search, Info, Send, Image as ImageIcon, MessageSquare, Bot, Edit2, Paperclip, X, Play, FileText, Plus, Settings } from 'lucide-react';
import { cn, getDisplayName } from '@/lib/utils';
import { FormattedText } from '@/lib/formatMessage';
import { useT, useI18n } from '@/lib/i18n/client';
import type { Formatters, Translator } from '@/lib/i18n/types';

// ───── Date Helpers ─────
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

function shouldShowDateHeader(messages: any[], idx: number): boolean {
    if (idx === 0) return true;
    const currDate = new Date(messages[idx].timestamp).toDateString();
    const prevDate = new Date(messages[idx - 1].timestamp).toDateString();
    return currDate !== prevDate;
}

export default function Inbox() {
    const t = useT('inbox');
    const tc = useT('common');
    const tn = useT('nav');
    const { formatDate, formatNumber } = useI18n();
    const [conversations, setConversations] = useState<any[]>([]);
    const [channels, setChannels] = useState<any[]>([]);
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
    // Excluded numbers: stored as a Set keyed by raw phone digits (no @s.whatsapp.net suffix).
    const [excludedSet, setExcludedSet] = useState<Set<string>>(new Set());
    const [settingsContacts, setSettingsContacts] = useState<any[]>([]);
    const [settingsSearch, setSettingsSearch] = useState('');

    useEffect(() => {
        activeConvRef.current = activeConv;
    }, [activeConv]);

    const [replyText, setReplyText] = useState('');
    const [isUploading, setIsUploading] = useState(false);
    const [pendingMedia, setPendingMedia] = useState<{ url: string, type: string, file: File } | null>(null);
    const fileInputRef = useRef<HTMLInputElement>(null);
    const [loading, setLoading] = useState(true);
    const socketRef = useRef<WebSocket | null>(null);
    const reconnectAttemptRef = useRef(0);
    const reconnectTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
    const messagesEndRef = useRef<HTMLDivElement>(null);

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
                                unread_count: isRead ? 0 : (updated[idx].unread_count || 0) + 1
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
        if (activeConv) {
            loadMessages(activeConv.id);
        }
    }, [activeConv?.id]);

    useEffect(() => {
        messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
    }, [messages]);

    const fetchConversations = async () => {
        setLoading(true);
        try {
            const params: any = {};
            if (selectedChannel) params.channel_id = selectedChannel;
            if (searchQuery.trim()) params.search = searchQuery.trim();
            const res = await api.get('/conversations', { params });
            setConversations(res.data || []);
        } catch (err) {
            console.error(err);
        } finally {
            setLoading(false);
        }
    };

    const fetchChannels = async () => {
        try {
            const res = await api.get('/tenants/');
            setChannels(res.data || []);
        } catch (err) {
            console.error(err);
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
        try {
            const list = Array.from(excludedSet);
            await api.put(`/tenants/channels/${selectedChannel}/config`, { excluded_numbers: list });
            setShowSettingsModal(false);
            toast.success(t('toast.settingsSaved'));
        } catch (err) {
            console.error(err);
            toast.error(t('toast.settingsSaveFailed'));
        }
    };

    const handleOpenNewChat = async () => {
        const channel = channels.find(c => c.type.startsWith('WHATSAPP') && (selectedChannel ? c.id === selectedChannel : true));
        if (!channel || !channel.device_id) {
            toast.info(t('toast.needWhatsAppChannel'));
            return;
        }
        setShowNewChatModal(true);
        try {
            const res = await api.get(`/channels/whatsapp/contacts?device_id=${channel.device_id}`);
            setContacts(res.data.contacts || []);
        } catch (err) {
            console.error('Failed to load contacts', err);
        }
    };

    const handleFileSelect = async (e: React.ChangeEvent<HTMLInputElement>) => {
        const file = e.target.files?.[0];
        if (!file) return;

        const type = file.type.startsWith('image/') ? 'IMAGE' : file.type.startsWith('video/') ? 'VIDEO' : 'FILE';
        const url = URL.createObjectURL(file);
        setPendingMedia({ url, type, file });
        // Auto-focus input
    };

    const handleSend = async (e: React.FormEvent) => {
        e.preventDefault();
        if ((!replyText.trim() && !pendingMedia) || !activeConv) return;

        const text = replyText;
        const media = pendingMedia;
        
        setReplyText('');
        setPendingMedia(null);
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

            await api.post(`/conversations/${activeConv.id}/messages`, { 
                content: text,
                msg_type: msgType,
                media_url: mediaUrl
            });

            const newMsg = {
                direction: 'OUTBOUND',
                content: text,
                timestamp: new Date().toISOString(),
                msg_type: msgType,
                media_url: mediaUrl
            };

            setMessages(prev => [...prev, newMsg]);
            setConversations(prev => prev.map(c =>
                c.id === activeConv.id ? { ...c, last_message: text || (msgType === 'IMAGE' ? t('list.photo') : t('list.video')), last_message_at: newMsg.timestamp } : c
            ));
        } catch (err) {
            console.error('Failed to send', err);
        } finally {
            setIsUploading(false);
        }
    };

    const getChannelStyle = (type: string) => {
        switch (type) {
            case 'WHATSAPP_UNOFFICIAL':
            case 'WHATSAPP_OFFICIAL': return 'bg-wa text-white border-wa';
            case 'INSTAGRAM': return 'bg-gradient-to-tr from-yellow-400 via-ig to-purple-500 text-white border-ig';
            default: return 'bg-surface-sunken text-ink border-surface-border';
        }
    };

    return (
        <div className="flex h-screen bg-surface-muted text-ink">
            <Sidebar />

            {/* ───── Conversation List ───── */}
            <div className="w-80 md:w-96 border-r border-surface-border flex flex-col bg-surface flex-shrink-0">
                <div className="p-6 border-b border-surface-border bg-surface space-y-4">
                    <div className="flex justify-between items-center">
                        <h1 className="text-2xl font-bold text-ink tracking-tight">{tn('inbox')}</h1>
                        <div className="flex gap-2">
                            <button onClick={handleOpenNewChat} className="p-2 bg-brand-500/10 text-brand-600 hover:bg-brand-500/20 rounded-xl transition-all" title={t('newChat.title')}>
                                <Plus className="w-5 h-5" />
                            </button>
                            <button onClick={handleOpenSettings} className="p-2 text-ink-soft hover:bg-surface-muted rounded-xl transition-all" title={t('header.channelSettings')}>
                                <Settings className="w-5 h-5" />
                            </button>
                        </div>
                    </div>

                    {/* Channel Filter */}
                    <div className="relative group">
                        <select
                            value={selectedChannel}
                            onChange={(e) => setSelectedChannel(e.target.value)}
                            className="w-full pl-4 pr-10 py-2.5 bg-surface-muted border border-surface-border rounded-xl text-sm text-ink-muted focus:ring-2 focus:ring-brand-500 focus:outline-none appearance-none cursor-pointer group-hover:border-brand-500/50 transition-all font-medium"
                        >
                            <option value="">{t('header.allChannels')}</option>
                            {channels.map(chan => (
                                <option key={chan.id} value={chan.id}>{chan.name}</option>
                            ))}
                        </select>
                        <div className="absolute inset-y-0 right-0 flex items-center pr-3 pointer-events-none text-ink-soft">
                            <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M19 9l-7 7-7-7"></path></svg>
                        </div>
                    </div>

                    {/* Search */}
                    <div className="relative group">
                        <Search className="w-4 h-4 absolute left-4 top-3 text-ink-soft group-focus-within:text-brand-600 transition-colors" />
                        <input
                            type="text"
                            placeholder={t('header.searchPlaceholder')}
                            value={searchQuery}
                            onChange={(e) => setSearchQuery(e.target.value)}
                            className="w-full pl-11 pr-4 py-2.5 bg-surface-muted border border-surface-border rounded-xl text-sm text-ink focus:ring-2 focus:ring-brand-500 focus:outline-none placeholder:text-ink-faint transition-all"
                        />
                    </div>
                </div>

                <div className="flex-1 overflow-y-auto custom-scrollbar">
                    {loading ? (
                        <div className="p-8 text-center text-ink-faint animate-pulse">{t('list.loading')}</div>
                    ) : conversations.length === 0 ? (
                        <div className="p-8 text-center text-ink-faint text-sm mt-10">
                            {searchQuery ? t('list.noResults') : t('list.empty')}
                        </div>
                    ) : (
                        conversations.map(conv => (
                            <button
                                key={conv.id}
                                onClick={() => setActiveConv(conv)}
                                className={cn(
                                    "w-full text-left p-4 border-b border-surface-border transition-all duration-200 flex items-start gap-4",
                                    activeConv?.id === conv.id ? "bg-brand-50 shadow-inner" : "hover:bg-surface-muted"
                                )}
                            >
                                <div className="w-14 h-14 rounded-2xl bg-brand-500/10 text-brand-600 font-bold flex items-center justify-center flex-shrink-0 text-xl relative overflow-hidden ring-1 ring-surface-border">
                                    {conv.contact_avatar ? (
                                        <img src={conv.contact_avatar} alt="" className="w-full h-full object-cover" />
                                    ) : (
                                        conv.contact_name ? conv.contact_name.charAt(0).toUpperCase() : '?'
                                    )}
                                    <div className={cn("absolute bottom-0 right-0 w-4 h-4 rounded-full border-2 border-surface", getChannelStyle(conv.channel_type))} />
                                </div>

                                <div className="flex-1 min-w-0 py-0.5">
                                    <div className="flex justify-between items-baseline mb-1">
                                        <div className="flex items-center gap-2 min-w-0 group/name">
                                            <h3 className={cn("truncate pr-1 text-[15px] tracking-tight", conv.unread_count > 0 ? "font-bold text-ink" : "font-semibold text-ink-muted")}>
                                                {getDisplayName(conv.contact_name, conv.contact_phone || conv.external_id)}
                                            </h3>
                                        </div>
                                        <span className="text-[10px] font-bold text-ink-soft uppercase tracking-tighter">
                                            {conv.last_message_at ? formatDate(conv.last_message_at, { hour: '2-digit', minute: '2-digit' }) : ''}
                                        </span>
                                    </div>
                                    <div className="flex items-center text-[10px] font-bold text-ink-soft mb-1.5 uppercase tracking-widest opacity-60">
                                        {conv.channel_name}
                                    </div>
                                    <p className={cn("text-sm truncate leading-snug", conv.unread_count > 0 ? "text-ink font-medium" : "text-ink-soft")}>
                                        {typingConvId === conv.id ? (
                                            <span className="text-brand-600 animate-pulse">{t('list.aiTyping')}</span>
                                        ) : (
                                            conv.last_message || t('list.attachment')
                                        )}
                                    </p>
                                </div>

                                {conv.unread_count > 0 && (
                                    <div className="bg-brand-500 text-white text-[10px] font-bold rounded-full w-5 h-5 flex items-center justify-center flex-shrink-0 shadow-lg shadow-brand-500/30">
                                        {conv.unread_count}
                                    </div>
                                )}
                            </button>
                        ))
                    )}
                </div>
            </div>

            {/* ───── Chat Panel ───── */}
            {activeConv ? (
                <div className="flex-1 flex flex-col bg-surface-muted min-w-0">
                    {/* Chat Header */}
                    <div className="h-20 border-b border-surface-border bg-surface-muted/80 backdrop-blur-md sticky top-0 z-10 flex items-center justify-between px-8">
                        <div className="flex items-center gap-4">
                            <div className="w-12 h-12 rounded-2xl bg-brand-500/10 text-brand-600 flex items-center justify-center text-xl font-bold overflow-hidden ring-1 ring-surface-border">
                                {activeConv.contact_avatar ? (
                                    <img src={activeConv.contact_avatar} alt="" className="w-full h-full object-cover" />
                                ) : (
                                    activeConv.contact_name?.charAt(0).toUpperCase()
                                )}
                            </div>
                            <div>
                                <div className="flex items-center gap-2 group">
                                    <h2 className="text-lg font-bold text-ink tracking-tight">
                                        {getDisplayName(activeConv.contact_name, activeConv.contact_phone || activeConv.external_id)}
                                    </h2>
                                    <button 
                                        onClick={() => setShowContactPanel(true)} 
                                        className="p-1.5 text-brand-600 hover:text-brand-700 hover:bg-brand-500/10 rounded-lg transition-all"
                                        title={t('chat.renameContact')}
                                    >
                                        <Edit2 className="w-4 h-4" />
                                    </button>
                                </div>
                                <div className="text-[10px] font-bold text-ink-soft flex items-center gap-1.5 uppercase tracking-widest mt-0.5">
                                    <span className={cn("w-2 h-2 rounded-full", getChannelStyle(activeConv.channel_type))} />
                                    {activeConv.channel_name || (CHANNEL_TYPE_KEY[activeConv.channel_type] ? t(CHANNEL_TYPE_KEY[activeConv.channel_type]) : t('channelType.other'))}
                                </div>
                            </div>
                        </div>
                        <div className="flex items-center gap-2">
                            <button
                                onClick={() => setShowContactPanel(!showContactPanel)}
                                className={cn(
                                    "p-2.5 rounded-xl transition-all border",
                                    showContactPanel ? "bg-brand-500/10 text-brand-600 border-brand-500/30" : "text-ink-soft hover:text-ink hover:bg-surface-muted border-transparent"
                                )}
                            >
                                <Info className="w-5 h-5" />
                            </button>
                        </div>
                    </div>

                    {/* Messages */}
                    <div className="flex-1 overflow-y-auto p-8 space-y-8 custom-scrollbar">
                        {messages.map((msg, idx) => {
                            const isOut = msg.direction === 'OUTBOUND';
                            const showHeader = shouldShowDateHeader(messages, idx);
                            
                            return (
                                <div key={msg.id || idx}>
                                    {showHeader && (
                                        <div className="flex items-center justify-center my-6">
                                            <span className="text-ink-soft text-[10px] uppercase tracking-widest font-bold">
                                                {formatDateHeader(msg.timestamp, t, formatDate)}
                                            </span>
                                        </div>
                                    )}
                                    <div className={cn("flex flex-col", isOut ? "items-end text-right" : "items-start text-left")}>
                                        <div className="max-w-[80%]">
                                            {msg.msg_type === 'IMAGE' && msg.media_url && (
                                                <div className="mb-3 rounded-2xl overflow-hidden border border-surface-border p-1 bg-surface-muted">
                                                    <img 
                                                        src={msg.media_url.startsWith('http') ? msg.media_url : `${process.env.NEXT_PUBLIC_API_URL}${msg.media_url}`} 
                                                        alt={t('chat.mediaAlt')} 
                                                        className="max-w-full max-h-[500px] object-contain rounded-xl" 
                                                    />
                                                </div>
                                            )}
                                            {msg.msg_type === 'VIDEO' && msg.media_url && (
                                                <div className="mb-3 rounded-2xl overflow-hidden border border-surface-border p-1 bg-black">
                                                    <video 
                                                        src={msg.media_url.startsWith('http') ? msg.media_url : `${process.env.NEXT_PUBLIC_API_URL}${msg.media_url}`} 
                                                        controls 
                                                        className="max-w-full max-h-[500px] mx-auto rounded-xl"
                                                    />
                                                </div>
                                            )}
                                            {msg.content && (
                                                <div className={cn(
                                                    "px-5 py-3 rounded-2xl text-[15px] leading-relaxed relative inline-block text-left",
                                                    isOut 
                                                      ? "bg-brand-600 text-white shadow-lg shadow-brand-500/30" 
                                                      : "bg-surface-sunken text-ink border border-surface-border"
                                                )}>
                                                    <FormattedText syntax="whatsapp" text={msg.content} />
                                                </div>
                                            )}
                                            <div className="text-[10px] mt-2 text-ink-soft font-bold uppercase tracking-widest flex items-center gap-1.5 justify-end">
                                                {formatDate(msg.timestamp, { hour: '2-digit', minute: '2-digit' })}
                                                {isOut && <span className="text-brand-600 text-xs text-bold">✓✓</span>}
                                            </div>
                                        </div>
                                    </div>
                                </div>
                            );
                        })}

                        {/* Typing Indicator */}
                        {typingConvId === activeConv?.id && (
                            <div className="flex max-w-[75%] mb-1">
                                <div className="bg-surface border border-surface-border rounded-2xl rounded-bl-sm shadow-sm px-4 py-3 flex items-center gap-2">
                                    <Bot className="w-4 h-4 text-brand-500" />
                                    <span className="text-sm text-ink-soft italic">{t('chat.thinking', { name: typingAgent })}</span>
                                    <span className="flex gap-0.5">
                                        <span className="w-1.5 h-1.5 bg-ink-faint rounded-full animate-bounce" style={{ animationDelay: '0ms' }} />
                                        <span className="w-1.5 h-1.5 bg-ink-faint rounded-full animate-bounce" style={{ animationDelay: '150ms' }} />
                                        <span className="w-1.5 h-1.5 bg-ink-faint rounded-full animate-bounce" style={{ animationDelay: '300ms' }} />
                                    </span>
                                </div>
                            </div>
                        )}
                        <div ref={messagesEndRef} />
                    </div>

                    {/* Input */}
                    <div className="p-6 bg-surface-muted border-t border-surface-border">
                        {pendingMedia && (
                            <div className="mb-4 p-3 bg-surface-sunken border border-surface-border rounded-2xl flex items-center gap-4 relative animate-in fade-in slide-in-from-bottom-2 shadow-soft">
                                <div className="w-16 h-16 rounded-xl overflow-hidden border border-surface-border bg-surface-muted flex-shrink-0">
                                    {pendingMedia.type === 'IMAGE' ? (
                                        <img src={pendingMedia.url} alt={t('composer.previewAlt')} className="w-full h-full object-cover" />
                                    ) : (
                                        <div className="w-full h-full flex items-center justify-center">
                                            <Play className="w-6 h-6 text-brand-600" />
                                        </div>
                                    )}
                                </div>
                                <div className="flex-1 min-w-0">
                                    <p className="text-xs font-bold text-ink truncate uppercase tracking-widest">{pendingMedia.file.name}</p>
                                    <p className="text-[10px] text-ink-soft font-medium">{t('composer.fileSize', { size: formatNumber(pendingMedia.file.size / 1024 / 1024, { minimumFractionDigits: 2, maximumFractionDigits: 2 }) })}</p>
                                </div>
                                <button 
                                    onClick={() => setPendingMedia(null)}
                                    className="p-2 hover:bg-surface-sunken rounded-xl text-ink-soft hover:text-ink transition-colors"
                                >
                                    <X className="w-5 h-5" />
                                </button>
                            </div>
                        )}
                        
                        <div className="max-w-4xl mx-auto w-full">
                            <form onSubmit={handleSend} className="flex items-center gap-3 bg-surface-muted p-2 pl-4 rounded-2xl border border-surface-border focus-within:border-brand-500/50 focus-within:ring-2 focus-within:ring-brand-500/20 transition-all shadow-soft">
                                <input 
                                    type="file" 
                                    ref={fileInputRef} 
                                    className="hidden" 
                                    accept="image/*,video/*"
                                    onChange={handleFileSelect}
                                />
                                <button 
                                    type="button" 
                                    onClick={() => fileInputRef.current?.click()}
                                    disabled={isUploading}
                                    className="p-2 text-ink-soft hover:text-brand-600 hover:bg-surface-muted rounded-xl transition-all disabled:opacity-50"
                                >
                                    <Paperclip className="w-5 h-5" />
                                </button>
                                <textarea
                                    value={replyText}
                                    onChange={e => setReplyText(e.target.value)}
                                    disabled={isUploading}
                                    onKeyDown={e => {
                                        if (e.key === 'Enter' && !e.shiftKey) {
                                            e.preventDefault();
                                            handleSend(e);
                                        }
                                    }}
                                    placeholder={isUploading ? t('composer.uploading') : t('composer.placeholder')}
                                    className="flex-1 bg-transparent resize-none max-h-32 min-h-[44px] py-3 text-ink focus:outline-none placeholder:text-ink-faint font-medium text-[15px]"
                                    rows={1}
                                />
                                <button
                                    type="submit"
                                    disabled={(!replyText.trim() && !pendingMedia) || isUploading}
                                    className="w-11 h-11 flex items-center justify-center bg-brand-600 hover:bg-brand-500 disabled:opacity-40 disabled:hover:bg-brand-600 text-white rounded-xl transition-all shadow-lg shadow-brand-500/30 active:scale-95"
                                >
                                    <Send className={cn("w-5 h-5", isUploading && "animate-pulse")} />
                                </button>
                            </form>
                        </div>
                    </div>
                </div>
            ) : (
                <div className="flex-1 flex items-center justify-center bg-surface-muted min-w-0">
                    <div className="text-center p-8">
                        <div className="w-24 h-24 bg-brand-500/10 rounded-3xl flex items-center justify-center mx-auto mb-6 ring-1 ring-brand-500/20">
                            <MessageSquare className="w-12 h-12 text-brand-600 opacity-50" />
                        </div>
                        <h2 className="text-2xl font-bold text-ink tracking-tight mb-2">{t('empty.title')}</h2>
                        <p className="text-ink-soft max-w-xs mx-auto text-sm font-medium">{t('empty.description')}</p>
                    </div>
                </div>
            )}

            {/* ───── Contact Detail Panel ───── */}
            {showContactPanel && activeConv && (
                <ContactPanel
                    conversation={activeConv}
                    onUpdate={(updated) => {
                        setActiveConv(updated);
                        setConversations(prev => prev.map(c => c.id === updated.id ? { ...c, ...updated } : c));
                    }}
                    onClose={() => setShowContactPanel(false)}
                />
            )}

            {/* ───── Settings Modal ───── */}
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
                    <div className="fixed inset-0 bg-ink/50 flex items-center justify-center z-50 p-4 animate-in fade-in">
                        <div className="bg-surface rounded-xl shadow-soft w-full max-w-lg overflow-hidden flex flex-col max-h-[80vh]">
                            <div className="p-4 border-b border-surface-border flex justify-between items-center bg-surface-muted/50 flex-shrink-0">
                                <div>
                                    <h2 className="font-semibold text-ink">{t('excluded.title')}</h2>
                                    <p className="text-xs text-ink-soft mt-0.5">{t('excluded.description')} {checkedCount > 0 && <span className="font-medium text-brand-600">{t('excluded.selected', { count: checkedCount })}</span>}</p>
                                </div>
                                <button onClick={() => setShowSettingsModal(false)} className="text-ink-soft hover:text-ink"><X className="w-5 h-5" /></button>
                            </div>

                            <div className="p-4 border-b border-surface-border flex-shrink-0">
                                <div className="relative">
                                    <Search className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-ink-soft" />
                                    <input
                                        type="text"
                                        value={settingsSearch}
                                        onChange={e => setSettingsSearch(e.target.value)}
                                        placeholder={t('excluded.searchPlaceholder')}
                                        className="w-full pl-9 pr-3 py-2 bg-surface-muted border border-surface-border rounded-lg text-sm focus:ring-2 focus:ring-brand-200 focus:border-brand-500 focus:outline-none placeholder:text-ink-faint"
                                    />
                                </div>
                            </div>

                            {settingsContacts.length > 0 && visibleContacts.length > 0 && (
                                <label className="flex items-center gap-3 px-4 py-2.5 border-b border-surface-border bg-surface-muted/40 cursor-pointer">
                                    <input
                                        type="checkbox"
                                        checked={allVisibleChecked}
                                        ref={el => { if (el) el.indeterminate = someVisibleChecked; }}
                                        onChange={toggleSelectAllVisible}
                                        className="w-4 h-4 accent-brand-600 cursor-pointer"
                                    />
                                    <span className="text-xs font-semibold text-ink-soft uppercase tracking-wider">
                                        {allVisibleChecked
                                            ? t('excluded.deselectAll', { total: visiblePhones.length })
                                            : someVisibleChecked
                                                ? t('excluded.selectAllPartial', { checked: visibleCheckedCount, total: visiblePhones.length })
                                                : t('excluded.selectAll', { total: visiblePhones.length })}
                                    </span>
                                </label>
                            )}

                            <div className="flex-1 overflow-y-auto custom-scrollbar">
                                {settingsContacts.length === 0 ? (
                                    <div className="p-8 text-center text-sm text-ink-soft">
                                        {t('excluded.noConversations')}
                                    </div>
                                ) : visibleContacts.length === 0 ? (
                                    <div className="p-8 text-center text-sm text-ink-soft">{t('excluded.noMatches')}</div>
                                ) : (
                                    visibleContacts.map(c => {
                                        const phone = c.contact_phone || c.external_id;
                                        if (!phone) return null;
                                        const checked = excludedSet.has(phone);
                                        const display = getDisplayName(c.contact_name, phone);
                                        return (
                                            <label
                                                key={c.id || phone}
                                                className="flex items-center gap-3 px-4 py-2.5 hover:bg-surface-muted border-b border-surface-border cursor-pointer transition-colors"
                                            >
                                                <input
                                                    type="checkbox"
                                                    checked={checked}
                                                    onChange={() => toggleExcluded(phone)}
                                                    className="w-4 h-4 accent-brand-600 cursor-pointer"
                                                />
                                                <div className="w-8 h-8 rounded-full bg-brand-500/10 text-brand-600 font-semibold flex items-center justify-center text-sm flex-shrink-0">
                                                    {(c.contact_name || phone).charAt(0).toUpperCase()}
                                                </div>
                                                <div className="flex-1 min-w-0">
                                                    <div className="text-sm text-ink truncate">{display}</div>
                                                    <div className="text-xs text-ink-soft truncate">{phone}</div>
                                                </div>
                                            </label>
                                        );
                                    })
                                )}
                            </div>

                            <div className="p-4 border-t border-surface-border flex justify-end gap-2 flex-shrink-0 bg-surface-muted/30">
                                <button onClick={() => setShowSettingsModal(false)} className="px-4 py-2 text-sm font-medium text-ink-muted hover:bg-surface-sunken rounded-lg transition-colors">{tc('actions.cancel')}</button>
                                <button onClick={handleSaveSettings} className="px-4 py-2 text-sm font-semibold text-white bg-brand-600 hover:bg-brand-700 rounded-lg transition-colors">{tc('actions.save')}</button>
                            </div>
                        </div>
                    </div>
                );
            })()}

            {/* ───── New Chat Modal ───── */}
            {showNewChatModal && (
                <div className="fixed inset-0 bg-ink/50 flex items-center justify-center z-50 p-4 animate-in fade-in">
                    <div className="bg-surface rounded-xl shadow-soft w-full max-w-md overflow-hidden flex flex-col max-h-[80vh]">
                        <div className="p-4 border-b border-surface-border flex justify-between items-center bg-surface-muted/50 flex-shrink-0">
                            <h2 className="font-bold text-ink">{t('newChat.title')}</h2>
                            <button onClick={() => setShowNewChatModal(false)} className="text-ink-soft hover:text-ink-faint"><X className="w-5 h-5" /></button>
                        </div>
                        
                        <div className="p-4 border-b border-surface-border flex-shrink-0">
                            <label className="block text-xs font-semibold text-ink-soft uppercase tracking-wider mb-2">{t('newChat.manualNumber')}</label>
                            <form onSubmit={async (e) => {
                                e.preventDefault();
                                const form = e.target as HTMLFormElement;
                                const num = (form.elements.namedItem('phone') as HTMLInputElement).value;
                                if (!num) return;
                                try {
                                    const channel = channels.find(c => c.type.startsWith('WHATSAPP') && (selectedChannel ? c.id === selectedChannel : true));
                                    if(!channel) return;
                                    await api.post(`/conversations/start`, { phone: num, channel_id: channel.id });
                                    // Normally we'd redirect or refresh list
                                    fetchConversations();
                                    setShowNewChatModal(false);
                                } catch (err) {
                                    toast.info(t('toast.startChatCheckNumber', { phone: num }));
                                    // Fallback: Just trigger a send message?
                                    // Let's implement an actual create blank conversation endpoint if needed.
                                }
                            }} className="flex gap-2">
                                <input name="phone" placeholder={t('newChat.phonePlaceholder')} className="flex-1 border border-surface-border rounded-lg px-3 py-2 text-sm focus:ring-2 focus:ring-brand-500 outline-none" />
                                <button type="submit" className="px-4 py-2 bg-surface text-ink text-sm font-medium rounded-lg hover:bg-surface-sunken transition-colors">{t('newChat.start')}</button>
                            </form>
                        </div>

                        <div className="p-0 overflow-y-auto flex-1">
                            {contacts.length === 0 ? (
                                <div className="p-8 text-center text-ink-soft">
                                    <p>{t('newChat.loadingContacts')}</p>
                                </div>
                            ) : (
                                <div>
                                    <h3 className="px-4 py-2 text-xs font-semibold text-ink-soft uppercase tracking-wider bg-surface-muted sticky top-0">{t('newChat.syncedContacts')}</h3>
                                    {contacts.map((contact, idx) => {
                                        if (!contact.JID) return null;
                                        return (
                                        <button 
                                            key={idx}
                                            onClick={async () => {
                                                const phone = contact.JID.split('@')[0];
                                                try {
                                                    const channel = channels.find(c => c.type.startsWith('WHATSAPP') && (selectedChannel ? c.id === selectedChannel : true));
                                                    if(!channel) return;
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
                                            }}
                                            className="w-full flex items-center gap-3 p-3 hover:bg-surface-muted border-b border-surface-border text-left transition-colors"
                                        >
                                            <div className="w-10 h-10 rounded-full bg-brand-100 flex items-center justify-center text-brand-700 font-bold shrink-0">
                                                {(contact.FullName || contact.PushName || '?').charAt(0)}
                                            </div>
                                            <div className="truncate">
                                                <div className="font-medium text-sm text-ink truncate">{contact.FullName || contact.PushName || t('newChat.unknownContact')}</div>
                                                <div className="text-xs text-ink-soft">{contact.JID.split('@')[0]}</div>
                                            </div>
                                        </button>
                                    )})}
                                </div>
                            )}
                        </div>
                    </div>
                </div>
            )}
        </div>
    );
}


'use client';

import { useEffect, useRef, useState } from 'react';
import api from '@/lib/api';
import Sidebar from '@/components/Sidebar';
import { Search, Info, Send, Image as ImageIcon, MessageSquare } from 'lucide-react';
import { cn } from '@/lib/utils';

export default function Inbox() {
    const [conversations, setConversations] = useState<any[]>([]);
	const [channels, setChannels] = useState<any[]>([]);
	const [selectedChannel, setSelectedChannel] = useState<string>('');
    const [activeConv, setActiveConv] = useState<any | null>(null);
    const [messages, setMessages] = useState<any[]>([]);
    const [replyText, setReplyText] = useState('');
    const [loading, setLoading] = useState(true);
    const socketRef = useRef<WebSocket | null>(null);
    const messagesEndRef = useRef<HTMLDivElement>(null);

    useEffect(() => {
        fetchConversations();
		fetchChannels();
        initSocket();
        return () => { socketRef.current?.close(); };
    }, []);

	useEffect(() => {
		fetchConversations();
	}, [selectedChannel]);

    useEffect(() => {
        if (activeConv) {
            loadMessages(activeConv.id);
        }
    }, [activeConv?.id]);

    useEffect(() => {
        messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
    }, [messages]);

    const initSocket = () => {
        const token = localStorage.getItem('token');
        if (!token) return;

        const socketUrl = process.env.NEXT_PUBLIC_SOCKET_URL || 'ws://localhost:3000/ws';
        // Go backend WebSocket
        const socket = new WebSocket(`${socketUrl}?token=${token}`);

        socket.onmessage = (event) => {
            try {
                const data = JSON.parse(event.data);
                if (data.type === 'new_message') {
                    // Update conversations list
                    setConversations(prev => {
                        const idx = prev.findIndex(c => c.id === data.conversation_id);
                        const isRead = activeConv?.id === data.conversation_id;

                        if (idx !== -1) {
                            const updated = [...prev];
                            updated[idx] = {
                                ...updated[idx],
                                last_message: data.content,
                                last_message_at: new Date().toISOString(),
                                unread_count: isRead ? 0 : updated[idx].unread_count + 1
                            };
                            return updated.sort((a, b) => new Date(b.last_message_at).getTime() - new Date(a.last_message_at).getTime());
                        } else {
                            // Needs full refetch for new conv
                            fetchConversations();
                            return prev;
                        }
                    });

                    // Insert into active chat
                    if (activeConv?.id === data.conversation_id) {
                        setMessages(prev => [...prev, {
                            id: data.message_id,
                            direction: 'INBOUND',
                            content: data.content,
                            timestamp: new Date().toISOString()
                        }]);
                    }
                }
            } catch (err) {
                console.error('WS parse error', err);
            }
        };

        // We keep reference in state if needed, but simple WS connection handles it
        socketRef.current = socket;
    };

    const fetchConversations = async () => {
        setLoading(true);
        try {
			const params = selectedChannel ? { channel_id: selectedChannel } : {};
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

    const handleSend = async (e: React.FormEvent) => {
        e.preventDefault();
        if (!replyText.trim() || !activeConv) return;

        const text = replyText;
        setReplyText('');

        try {
            await api.post(`/conversations/${activeConv.id}/messages`, { content: text });

            const newMsg = {
                direction: 'OUTBOUND',
                content: text,
                timestamp: new Date().toISOString(),
                msg_type: 'TEXT'
            };

            setMessages(prev => [...prev, newMsg]);
            setConversations(prev => prev.map(c =>
                c.id === activeConv.id ? { ...c, last_message: text, last_message_at: newMsg.timestamp } : c
            ));
        } catch (err) {
            console.error('Failed to send', err);
        }
    };

    const getChannelStyle = (type: string) => {
        switch (type) {
            case 'WHATSAPP_UNOFFICIAL':
            case 'WHATSAPP_OFFICIAL': return 'bg-wa text-white border-wa';
            case 'INSTAGRAM': return 'bg-gradient-to-tr from-yellow-400 via-ig to-purple-500 text-white border-ig';
            default: return 'bg-gray-200 text-gray-800 border-gray-300';
        }
    };

    return (
        <div className="flex h-screen bg-white">
            <Sidebar />

            <div className="w-80 md:w-96 border-r border-gray-200 flex flex-col bg-gray-50 flex-shrink-0">
                <div className="p-4 border-b border-gray-200 bg-white space-y-3">
                    <h1 className="text-xl font-bold text-gray-800">Inbox</h1>
					
					{/* Channel Filter Dropdown */}
					<div className="relative">
						<select 
							value={selectedChannel}
							onChange={(e) => setSelectedChannel(e.target.value)}
							className="w-full pl-3 pr-10 py-2 border border-gray-300 rounded-lg text-sm bg-white focus:ring-2 focus:ring-brand-500 focus:outline-none appearance-none cursor-pointer"
						>
							<option value="">All Channels</option>
							{channels.map(chan => (
								<option key={chan.id} value={chan.id}>
									{chan.name}
								</option>
							))}
						</select>
						<div className="absolute inset-y-0 right-0 flex items-center pr-3 pointer-events-none text-gray-400">
							<svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M19 9l-7 7-7-7"></path></svg>
						</div>
					</div>

                    <div className="relative">
                        <Search className="w-5 h-5 absolute left-3 top-2.5 text-gray-400" />
                        <input
                            type="text"
                            placeholder="Search..."
                            className="w-full pl-10 pr-4 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-brand-500 focus:outline-none"
                        />
                    </div>
                </div>

                <div className="flex-1 overflow-y-auto">
                    {loading ? (
                        <div className="p-4 text-center text-gray-500">Loading...</div>
                    ) : conversations.length === 0 ? (
                        <div className="p-4 text-center text-gray-500 text-sm mt-10">No messages yet.</div>
                    ) : (
                        conversations.map(conv => (
                            <button
                                key={conv.id}
                                onClick={() => setActiveConv(conv)}
                                className={cn(
                                    "w-full text-left p-4 hover:bg-white border-b border-gray-100 transition-colors duration-150 flex items-start gap-3",
                                    activeConv?.id === conv.id ? "bg-white border-l-4 border-l-brand-500" : "border-l-4 border-l-transparent"
                                )}
                            >
                                <div className="w-12 h-12 rounded-full bg-brand-100 text-brand-700 font-bold flex items-center justify-center flex-shrink-0 text-xl relative">
                                    {conv.contact_name ? conv.contact_name.charAt(0).toUpperCase() : '?'}
                                    <div className={cn("absolute bottom-0 right-0 w-3.5 h-3.5 rounded-full border-2 border-white", getChannelStyle(conv.channel_type))} />
                                </div>

                                <div className="flex-1 min-w-0">
                                    <div className="flex justify-between items-baseline mb-1">
                                        <h3 className={cn("truncate pr-2", conv.unread_count > 0 ? "font-bold text-gray-900" : "font-semibold text-gray-700")}>
                                            {conv.contact_name}
                                        </h3>
                                        <span className="text-xs text-gray-500 whitespace-nowrap">
                                            {new Date(conv.last_message_at).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                                        </span>
                                    </div>
									<div className="flex items-center text-[10px] text-gray-400 mb-1 truncate">
										<span className={cn("w-1.5 h-1.5 rounded-full mr-1", getChannelStyle(conv.channel_type))} />
										{conv.channel_name}
									</div>
                                    <p className={cn("text-sm truncate", conv.unread_count > 0 ? "text-gray-900 font-medium" : "text-gray-500")}>
                                        {conv.last_message || 'Attachment'}
                                    </p>
                                </div>

                                {conv.unread_count > 0 && (
                                    <div className="bg-brand-500 text-white text-xs font-bold rounded-full w-5 h-5 flex items-center justify-center flex-shrink-0">
                                        {conv.unread_count}
                                    </div>
                                )}
                            </button>
                        ))
                    )}
                </div>
            </div>

            {activeConv ? (
                <div className="flex-1 flex flex-col bg-gray-50 min-w-0">
                    <div className="h-16 border-b border-gray-200 bg-white flex items-center justify-between px-6">
                        <div className="flex items-center gap-3">
                            <div className="w-10 h-10 rounded-full bg-brand-100 text-brand-700 flex items-center justify-center text-lg font-bold">
                                {activeConv.contact_name.charAt(0).toUpperCase()}
                            </div>
                            <div>
                                <h2 className="font-bold text-gray-900">{activeConv.contact_name}</h2>
                                <div className="text-xs text-gray-500 flex items-center gap-1">
                                    <span className={cn("w-2 h-2 rounded-full", getChannelStyle(activeConv.channel_type))} />
                                    {activeConv.channel_type.replace('_', ' ')}
                                </div>
                            </div>
                        </div>
                    </div>

                    <div className="flex-1 overflow-y-auto p-6 space-y-4">
                        {messages.map((msg, idx) => {
                            const isOut = msg.direction === 'OUTBOUND';
                            return (
                                <div key={idx} className={cn("flex max-w-[75%]", isOut ? "ml-auto justify-end" : "")}>
                                    <div className={cn(
                                        "rounded-2xl px-4 py-2",
                                        isOut
                                            ? "bg-brand-600 text-white rounded-br-sm"
                                            : "bg-white border border-gray-200 text-gray-900 rounded-bl-sm shadow-sm"
                                    )}>
                                        {msg.msg_type === 'IMAGE' && msg.media_url ? (
                                            <div className="mb-2 rounded-lg overflow-hidden border border-black/10">
                                                <img src={msg.media_url} alt="media" className="max-w-full max-h-64 object-contain" />
                                            </div>
                                        ) : null}
                                        <p className="whitespace-pre-wrap break-words text-[15px]">{msg.content}</p>
                                        <div className={cn(
                                            "text-[10px] text-right mt-1 opacity-70",
                                            isOut ? "text-brand-100" : "text-gray-400"
                                        )}>
                                            {new Date(msg.timestamp).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                                        </div>
                                    </div>
                                </div>
                            );
                        })}
                        <div ref={messagesEndRef} />
                    </div>

                    <div className="p-4 bg-white border-t border-gray-200">
                        <form onSubmit={handleSend} className="flex items-end gap-2 bg-gray-50 p-2 rounded-xl border border-gray-200 focus-within:ring-2 focus-within:ring-brand-500 transition-all">
                            <button type="button" className="p-2 text-gray-400 hover:text-brand-600 rounded-full transition-colors flex-shrink-0">
                                <ImageIcon className="w-5 h-5" />
                            </button>
                            <textarea
                                value={replyText}
                                onChange={e => setReplyText(e.target.value)}
                                onKeyDown={e => {
                                    if (e.key === 'Enter' && !e.shiftKey) {
                                        e.preventDefault();
                                        handleSend(e);
                                    }
                                }}
                                placeholder={`Type a message...`}
                                className="flex-1 bg-transparent resize-none max-h-32 min-h-[40px] py-2 focus:outline-none"
                                rows={1}
                            />
                            <button
                                type="submit"
                                disabled={!replyText.trim()}
                                className="p-2.5 bg-brand-600 hover:bg-brand-700 disabled:opacity-50 disabled:hover:bg-brand-600 text-white rounded-full transition-colors flex-shrink-0 shadow-sm"
                            >
                                <Send className="w-5 h-5 ml-0.5" />
                            </button>
                        </form>
                    </div>
                </div>
            ) : (
                <div className="flex-1 flex items-center justify-center bg-gray-50 min-w-0">
                    <div className="text-center text-gray-400">
                        <MessageSquare className="w-16 h-16 mx-auto mb-4 opacity-20" />
                        <p className="text-lg font-medium">Select a conversation to start messaging</p>
                    </div>
                </div>
            )}
        </div>
    );
}

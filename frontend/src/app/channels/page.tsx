'use client';

import { useEffect, useState } from 'react';
import Sidebar from '@/components/Sidebar';
import api from '@/lib/api';
import { QrCode, Phone, PowerOff, Bot, Plus } from 'lucide-react';

export default function Channels() {
    const [channels, setChannels] = useState<any[]>([]);
    const [agents, setAgents] = useState<any[]>([]);
    
    // Track statuses of multiple WA connections
    const [waStatuses, setWaStatuses] = useState<Record<string, any>>({});
    
    // Track QRs uniquely for disconnected device reconnects
    const [qrCodes, setQrCodes] = useState<Record<string, string>>({});
    
    // Track QR specifically for adding a brand new connection
    const [qrCodeData, setQrCodeData] = useState<{qr: string, device_id: string} | null>(null);
    
    const [loading, setLoading] = useState(true);

    useEffect(() => {
        fetchChannels();
        fetchAgents();
    }, []);

    const fetchAgents = async () => {
        try {
            const res = await api.get('/agents/');
            setAgents(res.data || []);
        } catch (err) {
            console.error('Failed to fetch agents', err);
        }
    };

    const fetchChannels = async () => {
        try {
            const res = await api.get('/tenants/');
            const data = res.data || [];
            
            // Check status for all WA channels
            const waChannels = data.filter((c: any) => c.type === 'WHATSAPP_UNOFFICIAL');
            waChannels.forEach((c: any) => {
                if (c.device_id) checkWaStatus(c.device_id);
            });
            
            setChannels(data);
        } catch (err) {
            console.error(err);
        } finally {
            setLoading(false);
        }
    };

    const checkWaStatus = async (device_id: string) => {
        try {
            const res = await api.get(`/channels/whatsapp/status?device_id=${device_id}`);
            setWaStatuses(prev => ({ ...prev, [device_id]: res.data }));
        } catch (err) {
            console.error(err);
        }
    };

    // For brand new numbers
    const fetchQRNew = async () => {
        try {
            const res = await api.get('/channels/whatsapp/qr');
            const data = res.data;
            setQrCodeData(data);

            const interval = setInterval(async () => {
                try {
                    const statusRes = await api.get(`/channels/whatsapp/status?device_id=${data.device_id}`);
                    if (statusRes.data.connected) {
                        clearInterval(interval);
                        setWaStatuses(prev => ({ ...prev, [data.device_id]: statusRes.data }));
                        setQrCodeData(null);
                        fetchChannels(); // refresh full list
                    }
                } catch (e) { }
            }, 5000);
            
            setTimeout(() => clearInterval(interval), 120000);
            
        } catch (err) {
            alert('Failed to get QR Code. Backend might be down.');
        }
    };

    // For reconnecting existing numbers
    const fetchQRForDevice = async (device_id: string) => {
        try {
            const res = await api.get(`/channels/whatsapp/qr?device_id=${device_id}`);
            setQrCodes(prev => ({ ...prev, [device_id]: res.data.qr }));

            const interval = setInterval(async () => {
                try {
                    const statusRes = await api.get(`/channels/whatsapp/status?device_id=${device_id}`);
                    if (statusRes.data.connected) {
                        clearInterval(interval);
                        setWaStatuses(prev => ({ ...prev, [device_id]: statusRes.data }));
                        setQrCodes(prev => ({ ...prev, [device_id]: '' }));
                        fetchChannels(); 
                    }
                } catch (e) { }
            }, 5000);
            
            setTimeout(() => clearInterval(interval), 120000);
        } catch (err) {
            alert('Failed to get QR Code. Backend might be down.');
        }
    };

    const disconnectWa = async (device_id: string) => {
        try {
            await api.post(`/channels/whatsapp/disconnect?device_id=${device_id}`);
            setWaStatuses(prev => ({ ...prev, [device_id]: { connected: false } }));
            fetchChannels(); // refresh full list
        } catch (err) {
            alert('Failed to disconnect');
        }
    };

    const handleAssignAgent = async (channelId: string, agentId: string) => {
        try {
            await api.put(`/tenants/channels/${channelId}/agent`, { ai_agent_id: agentId });
            fetchChannels(); // Refresh channels to update ai_agent_id locally
        } catch (err) {
            alert('Failed to assign AI Agent');
        }
    };

    const waChannels = channels.filter(c => c.type === 'WHATSAPP_UNOFFICIAL');

    return (
        <div className="flex h-screen bg-gray-50">
            <Sidebar />
            <div className="flex-1 overflow-auto p-8">
                <h1 className="text-2xl font-bold text-gray-900 mb-2">Connected Channels</h1>
                <p className="text-gray-600 mb-8">Manage integrations for your workspace.</p>

                <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
                    
                    {/* Render existing WhatsApp Channels (Connected or Disconnected) */}
                    {waChannels.map((channel) => {
                        const deviceId = channel.device_id;
                        const status = waStatuses[deviceId];
                        const isConnected = status?.connected || channel.status === 'CONNECTED';
                        const isScanning = !!qrCodes[deviceId];
                        
                        return (
                            <div key={channel.id} className="bg-white border text-center border-gray-200 rounded-2xl shadow-sm p-6 flex flex-col items-center">
                                <div className={`w-16 h-16 rounded-full flex items-center justify-center mb-4 ${isConnected ? 'bg-green-100 text-green-600' : 'bg-red-100 text-red-600'}`}>
                                    <Phone className="w-8 h-8" />
                                </div>
                                <h2 className="text-xl font-bold text-gray-900 mb-1">WhatsApp Web</h2>
                                <p className="text-sm text-gray-500 mb-6 text-center">
                                    {channel.name} 
                                </p>

                                <div className="w-full">
                                    {isConnected ? (
                                        <>
                                            <div className="bg-green-50 border border-green-200 rounded-lg p-4 mb-4 text-left flex justify-between items-center">
                                                <div>
                                                    <span className="block text-green-800 font-medium">Connected</span>
                                                    {status?.phone && <span className="block text-green-600 text-sm">{status.name} ({status.phone})</span>}
                                                </div>
                                                <div className="h-3 w-3 bg-green-500 rounded-full animate-pulse" />
                                            </div>

                                            <div className="mb-4 text-left border border-gray-200 rounded-lg p-3 bg-gray-50 flex flex-col space-y-2">
                                                <label className="text-sm font-medium text-gray-700 flex items-center">
                                                    <Bot className="w-4 h-4 mr-1.5 text-gray-400" />
                                                    Assigned AI Agent
                                                </label>
                                                <select 
                                                    value={channel.ai_agent_id || ''} 
                                                    onChange={(e) => handleAssignAgent(channel.id, e.target.value)}
                                                    className="w-full text-sm py-1.5 px-2 border border-gray-300 rounded-md focus:ring-brand-500 focus:border-brand-500 outline-none cursor-pointer"
                                                >
                                                    <option value="">None (Human Only)</option>
                                                    {agents.map(agent => (
                                                        <option key={agent.id} value={agent.id}>{agent.name}</option>
                                                    ))}
                                                </select>
                                            </div>
                                            
                                            <button
                                                onClick={() => disconnectWa(deviceId)}
                                                className="w-full py-2 bg-red-50 text-red-600 hover:bg-red-100 font-medium rounded-lg transition border border-red-200 flex items-center justify-center"
                                            >
                                                <PowerOff className="w-4 h-4 mr-2" />
                                                Disconnect
                                            </button>
                                        </>
                                    ) : isScanning ? (
                                        <div className="space-y-4 w-full text-center">
                                            <div className="bg-white p-4 border-2 border-dashed border-gray-300 rounded-xl mx-auto flex items-center justify-center">
                                                <img
                                                    src={qrCodes[deviceId]}
                                                    alt="WhatsApp QR Code"
                                                    className="w-48 h-48 object-contain bg-white"
                                                    onError={(e) => { (e.target as HTMLImageElement).src = `https://api.qrserver.com/v1/create-qr-code/?size=200x200&data=${encodeURIComponent(qrCodes[deviceId])}`; }}
                                                />
                                            </div>
                                            <p className="text-sm text-gray-500">Scan this QR in your WhatsApp app to reconnect</p>
                                            <button onClick={() => setQrCodes(prev => ({...prev, [deviceId]: ''}))} className="w-full mt-2 py-2 bg-gray-100 text-gray-600 hover:bg-gray-200 font-medium rounded-lg transition">Cancel</button>
                                        </div>
                                    ) : (
                                        <>
                                            <div className="bg-red-50 border border-red-200 rounded-lg p-4 mb-4 text-left flex justify-between items-center">
                                                <span className="block text-red-800 font-medium">Disconnected</span>
                                                <div className="h-3 w-3 bg-red-500 rounded-full" />
                                            </div>

                                            <div className="mb-4 text-left border border-gray-200 rounded-lg p-3 bg-gray-50 flex flex-col space-y-2">
                                                <label className="text-sm font-medium text-gray-700 flex items-center opacity-75">
                                                    <Bot className="w-4 h-4 mr-1.5 text-gray-400" />
                                                    Assigned AI Agent
                                                </label>
                                                <select 
                                                    value={channel.ai_agent_id || ''} 
                                                    onChange={(e) => handleAssignAgent(channel.id, e.target.value)}
                                                    className="w-full text-sm py-1.5 px-2 border border-gray-300 rounded-md focus:ring-brand-500 focus:border-brand-500 outline-none cursor-pointer"
                                                >
                                                    <option value="">None (Human Only)</option>
                                                    {agents.map(agent => (
                                                        <option key={agent.id} value={agent.id}>{agent.name}</option>
                                                    ))}
                                                </select>
                                            </div>
                                            
                                            <button
                                                onClick={() => fetchQRForDevice(deviceId)}
                                                className="w-full py-2 bg-wa hover:bg-wa-dark text-white font-medium rounded-lg transition flex items-center justify-center"
                                            >
                                                <QrCode className="w-5 h-5 mr-2" />
                                                Generate Login QR
                                            </button>
                                        </>
                                    )}
                                </div>
                            </div>
                        );
                    })}

                    {/* Add New WhatsApp Number Panel */}
                    <div className="bg-white border border-gray-200 border-dashed rounded-2xl shadow-sm p-6 flex flex-col items-center justify-center min-h-[400px]">
                        {!qrCodeData ? (
                            <div className="text-center">
                                <div className="w-16 h-16 bg-gray-100 text-gray-500 rounded-full flex items-center justify-center mb-4 mx-auto">
                                    <Plus className="w-8 h-8" />
                                </div>
                                <h2 className="text-xl font-bold text-gray-900 mb-2">Add New WhatsApp</h2>
                                <p className="text-sm text-gray-500 mb-6 px-4">
                                    Connect another number to your workspace.
                                </p>
                                <button
                                    onClick={fetchQRNew}
                                    className="px-6 py-2.5 bg-wa hover:bg-wa-dark text-white font-medium rounded-lg transition flex items-center mx-auto"
                                >
                                    <QrCode className="w-5 h-5 mr-2" />
                                    Generate Login QR
                                </button>
                            </div>
                        ) : (
                            <div className="space-y-4 w-full text-center">
                                <h2 className="text-lg font-bold text-gray-900">Scan QR Code</h2>
                                <div className="bg-white p-4 border-2 border-dashed border-gray-300 rounded-xl mx-auto flex items-center justify-center w-56 h-56">
                                    <img
                                        src={qrCodeData.qr}
                                        alt="WhatsApp QR Code"
                                        className="w-48 h-48 object-contain bg-white"
                                        onError={(e) => { (e.target as HTMLImageElement).src = `https://api.qrserver.com/v1/create-qr-code/?size=200x200&data=${encodeURIComponent(qrCodeData.qr)}`; }}
                                    />
                                </div>
                                <p className="text-sm text-gray-500">Scan this QR in your WhatsApp app → Linked Devices</p>
                                <button onClick={() => setQrCodeData(null)} className="w-full mt-4 py-2 bg-gray-100 text-gray-600 hover:bg-gray-200 font-medium rounded-lg transition">Cancel</button>
                            </div>
                        )}
                    </div>
                    
                </div>
            </div>
        </div>
    );
}

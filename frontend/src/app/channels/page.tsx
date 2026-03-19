'use client';

import { useEffect, useState } from 'react';
import Sidebar from '@/components/Sidebar';
import api from '@/lib/api';
import { QrCode, Phone, PowerOff } from 'lucide-react';

export default function Channels() {
    const [channels, setChannels] = useState<any[]>([]);
    const [waStatus, setWaStatus] = useState<any>(null);
    const [qrCode, setQrCode] = useState<string | null>(null);
    const [loading, setLoading] = useState(true);

    useEffect(() => {
        fetchChannels();
        // For WhatsApp QR code scanning we need to check GoWA status
        checkWaStatus();
    }, []);

    const fetchChannels = async () => {
        try {
            const res = await api.get('/tenants/');
            setChannels(res.data || []);
        } catch (err) {
            console.error(err);
        } finally {
            setLoading(false);
        }
    };

    const checkWaStatus = async () => {
        try {
            const res = await api.get('/channels/whatsapp/status');
            setWaStatus(res.data);
        } catch (err) {
            console.error(err);
        }
    };

    const fetchQR = async () => {
        try {
            const res = await api.get('/channels/whatsapp/qr');
            setQrCode(res.data.qr);

            // Auto-poll status while QR is shown
            const interval = setInterval(async () => {
                try {
                    const status = await api.get('/channels/whatsapp/status');
                    if (status.data.connected) {
                        clearInterval(interval);
                        setWaStatus(status.data);
                        setQrCode(null);
                    }
                } catch (e) { }
            }, 5000);
        } catch (err) {
            alert('Failed to get QR Code. Backend might be down.');
        }
    };

    const disconnectWa = async () => {
        try {
            await api.post('/channels/whatsapp/disconnect');
            setWaStatus({ connected: false });
            setQrCode(null);
        } catch (err) {
            alert('Failed to disconnect');
        }
    };

    return (
        <div className="flex h-screen bg-gray-50">
            <Sidebar />
            <div className="flex-1 overflow-auto p-8">
                <h1 className="text-2xl font-bold text-gray-900 mb-2">Connected Channels</h1>
                <p className="text-gray-600 mb-8">Manage integrations for your workspace.</p>

                <div className="grid grid-cols-1 max-w-xl">

                    {/* WhatsApp (Unofficial QR) Panel */}
                    <div className="bg-white border text-center border-gray-200 rounded-2xl shadow-sm p-6 flex flex-col items-center">
                        <div className="w-16 h-16 bg-green-100 text-green-600 rounded-full flex items-center justify-center mb-4">
                            <Phone className="w-8 h-8" />
                        </div>
                        <h2 className="text-xl font-bold text-gray-900 mb-1">WhatsApp Web</h2>
                        <p className="text-sm text-gray-500 mb-6 text-center">
                            Connect your number via QR code scan (GoWA gateway).
                        </p>

                        {loading ? (
                            <p className="text-gray-400">Loading...</p>
                        ) : waStatus?.connected ? (
                            <div className="w-full">
                                <div className="bg-green-50 border border-green-200 rounded-lg p-4 mb-4 text-left flex justify-between items-center">
                                    <div>
                                        <span className="block text-green-800 font-medium">Connected successfully</span>
                                        <span className="block text-green-600 text-sm">{waStatus.name} ({waStatus.phone})</span>
                                    </div>
                                    <div className="h-3 w-3 bg-green-500 rounded-full animate-pulse" />
                                </div>
                                <button
                                    onClick={disconnectWa}
                                    className="w-full py-2 bg-red-50 text-red-600 hover:bg-red-100 font-medium rounded-lg transition border border-red-200"
                                >
                                    <PowerOff className="w-4 h-4 inline mr-2 -mt-0.5" />
                                    Disconnect
                                </button>
                            </div>
                        ) : qrCode ? (
                            <div className="space-y-4 w-full">
                                <div className="bg-white p-4 border-2 border-dashed border-gray-300 rounded-xl mx-auto flex items-center justify-center">
                                    <img
                                        src={qrCode}
                                        alt="WhatsApp QR Code"
                                        className="w-48 h-48 object-contain"
                                        onError={(e) => { (e.target as HTMLImageElement).src = `https://api.qrserver.com/v1/create-qr-code/?size=200x200&data=${encodeURIComponent(qrCode)}`; }}
                                    />
                                </div>
                                <p className="text-sm text-gray-500">Scan this QR in your WhatsApp app → Linked Devices</p>
                                <button onClick={() => setQrCode(null)} className="w-full py-2 bg-gray-100 text-gray-600 hover:bg-gray-200 font-medium rounded-lg transition">Cancel</button>
                            </div>
                        ) : (
                            <button
                                onClick={fetchQR}
                                className="w-full py-2.5 bg-wa hover:bg-wa-dark text-white font-medium rounded-lg transition flex items-center justify-center"
                            >
                                <QrCode className="w-5 h-5 mr-2" />
                                Generate Login QR
                            </button>
                        )}
                    </div>
                </div>
            </div>
        </div>
    );
}

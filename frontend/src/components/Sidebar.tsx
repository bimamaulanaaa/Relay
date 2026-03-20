'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import { MessageSquare, LayoutDashboard, Settings, LogOut, Blocks, Bot } from 'lucide-react';
import { cn } from '@/lib/utils';

export default function Sidebar() {
    const pathname = usePathname();
    const router = useRouter();
    const [workspace, setWorkspace] = useState<any>(null);
    const [agent, setAgent] = useState<any>(null);

    useEffect(() => {
        const wsStr = localStorage.getItem('workspace');
        const agStr = localStorage.getItem('agent');
        if (wsStr) setWorkspace(JSON.parse(wsStr));
        if (agStr) setAgent(JSON.parse(agStr));
    }, []);

    const handleLogout = () => {
        localStorage.removeItem('token');
        localStorage.removeItem('workspace');
        localStorage.removeItem('agent');
        router.push('/login');
    };

    const menu = [
        { name: 'Inbox', icon: MessageSquare, href: '/inbox' },
        { name: 'Channels', icon: Blocks, href: '/channels' },
        { name: 'AI Agents', icon: Bot, href: '/agents' },
        { name: 'Dashboard', icon: LayoutDashboard, href: '/dashboard' },
    ];

    return (
        <div className="w-16 md:w-64 h-screen bg-gray-900 text-white flex flex-col transition-all duration-300 shrink-0">
            <div className="h-16 flex items-center justify-center md:justify-start md:px-6 border-b border-gray-800">
                <span className="text-xl font-bold tracking-tight text-white hidden md:block">
                    {workspace?.name || 'SatuChat'}
                </span>
                <span className="text-xl font-bold tracking-tight text-brand-400 md:hidden">SC</span>
            </div>

            <div className="flex-1 py-4 overflow-y-auto overflow-x-hidden">
                <nav className="space-y-1 md:px-3">
                    {menu.map(item => {
                        const isActive = pathname.startsWith(item.href);
                        return (
                            <Link
                                key={item.href}
                                href={item.href}
                                className={cn(
                                    "flex items-center justify-center md:justify-start px-3 py-3 mx-2 md:mx-0 rounded-lg transition-colors group",
                                    isActive ? "bg-brand-600 text-white" : "text-gray-400 hover:bg-gray-800 hover:text-white"
                                )}
                                title={item.name}
                            >
                                <item.icon className={cn("w-5 h-5 flex-shrink-0", isActive ? "text-white" : "text-gray-400 group-hover:text-white")} />
                                <span className="ml-3 hidden md:block font-medium">{item.name}</span>
                            </Link>
                        );
                    })}
                </nav>
            </div>

            <div className="p-4 border-t border-gray-800">
                <button
                    onClick={handleLogout}
                    className="flex items-center justify-center md:justify-start w-full p-2 text-gray-400 hover:text-white hover:bg-gray-800 rounded-lg transition-colors group"
                    title="Logout"
                >
                    <LogOut className="w-5 h-5" />
                    <span className="ml-3 hidden md:block font-medium truncate">Logout</span>
                </button>
            </div>
        </div>
    );
}

'use client';

import { useEffect, useState } from 'react';
import Sidebar from '@/components/Sidebar';
import api from '@/lib/api';
import { Bot, Plus, Trash2, Edit2, CheckCircle2, XCircle, Calendar, CalendarCheck } from 'lucide-react';

interface Agent {
    id: string;
    name: string;
    system_prompt: string;
    knowledge_base: string;
    status: boolean;
}

export default function Agents() {
    const [agents, setAgents] = useState<Agent[]>([]);
    const [loading, setLoading] = useState(true);
    
    // Form state
    const [isEditing, setIsEditing] = useState(false);
    const [currentAgent, setCurrentAgent] = useState<Agent | null>(null);
    const [name, setName] = useState('');
    const [systemPrompt, setSystemPrompt] = useState('');
    const [knowledgeBase, setKnowledgeBase] = useState('');
    const [status, setStatus] = useState(true);
    const [googleConnected, setGoogleConnected] = useState(false);

    useEffect(() => {
        fetchAgents();
    }, []);

    const fetchAgents = async () => {
        try {
            const res = await api.get('/agents/');
            setAgents(res.data || []);
        } catch (err) {
            console.error('Failed to fetch AI agents', err);
        } finally {
            setLoading(false);
        }
    };

    const handleSave = async (e: React.FormEvent) => {
        e.preventDefault();
        try {
            const payload = {
                name,
                system_prompt: systemPrompt,
                knowledge_base: knowledgeBase,
                status
            };

            if (currentAgent) {
                await api.put(`/agents/${currentAgent.id}`, payload);
                alert('Agent updated successfully!');
            } else {
                await api.post('/agents/', payload);
                alert('Agent created successfully!');
            }
            setIsEditing(false);
            fetchAgents();
        } catch (err) {
            alert('Failed to save agent');
            console.error(err);
        }
    };

    const handleDelete = async (id: string) => {
        if (!confirm('Are you sure you want to delete this AI agent?')) return;
        try {
            await api.delete(`/agents/${id}`);
            fetchAgents();
        } catch (err) {
            alert('Failed to delete agent');
        }
    };

    const openCreateForm = () => {
        setCurrentAgent(null);
        setName('');
        setSystemPrompt('You are a helpful customer support agent for our business. Always be polite and concise.');
        setKnowledgeBase('');
        setStatus(true);
        setGoogleConnected(false);
        setIsEditing(true);
    };

    const openEditForm = (agent: Agent) => {
        setCurrentAgent(agent);
        setName(agent.name);
        setSystemPrompt(agent.system_prompt || '');
        setKnowledgeBase(agent.knowledge_base || '');
        setStatus(agent.status);
        // Mocking integration state for edit
        setGoogleConnected(agent.name.includes('Calendar')); 
        setIsEditing(true);
    };

    return (
        <div className="flex h-screen bg-gray-50">
            <Sidebar />
            <div className="flex-1 overflow-auto p-8">
                
                {!isEditing ? (
                    <>
                        <div className="flex justify-between items-center mb-8">
                            <div>
                                <h1 className="text-2xl font-bold text-gray-900 mb-2">AI Agents</h1>
                                <p className="text-gray-600">Configure auto-reply agents with custom knowledge bases.</p>
                            </div>
                            <button
                                onClick={openCreateForm}
                                className="px-4 py-2 bg-brand-600 hover:bg-brand-700 text-white font-medium rounded-lg transition-colors flex items-center"
                            >
                                <Plus className="w-5 h-5 mr-1.5" />
                                Create Agent
                            </button>
                        </div>

                        {loading ? (
                            <div className="text-center py-10 text-gray-500">Loading agents...</div>
                        ) : agents.length === 0 ? (
                            <div className="text-center py-12 bg-white rounded-2xl border border-gray-100 shadow-sm">
                                <Bot className="w-12 h-12 text-gray-300 mx-auto mb-4" />
                                <h3 className="text-lg font-medium text-gray-900 mb-1">No AI Agents</h3>
                                <p className="text-gray-500 mb-4">You haven't created any AI agents yet.</p>
                                <button onClick={openCreateForm} className="text-brand-600 font-medium hover:text-brand-700">
                                    Create your first agent &rarr;
                                </button>
                            </div>
                        ) : (
                            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
                                {agents.map(agent => (
                                    <div key={agent.id} className="bg-white border border-gray-200 rounded-2xl shadow-sm p-6 hover:border-brand-300 hover:shadow-md transition">
                                        <div className="flex justify-between items-start mb-4">
                                            <div className="w-12 h-12 bg-brand-100 text-brand-600 rounded-xl flex items-center justify-center">
                                                <Bot className="w-6 h-6" />
                                            </div>
                                            <div className="flex space-x-1">
                                                <button onClick={() => openEditForm(agent)} className="p-1.5 text-gray-400 hover:text-brand-600 hover:bg-brand-50 rounded-md transition">
                                                    <Edit2 className="w-4 h-4" />
                                                </button>
                                                <button onClick={() => handleDelete(agent.id)} className="p-1.5 text-gray-400 hover:text-red-600 hover:bg-red-50 rounded-md transition">
                                                    <Trash2 className="w-4 h-4" />
                                                </button>
                                            </div>
                                        </div>
                                        <div className="flex items-center space-x-2 mb-1">
                                            <h3 className="text-lg font-bold text-gray-900">{agent.name}</h3>
                                            {agent.status ? (
                                                <span className="flex items-center text-xs font-medium text-green-700 bg-green-100 px-2 py-0.5 rounded-full">
                                                    <CheckCircle2 className="w-3 h-3 mr-1" /> Active
                                                </span>
                                            ) : (
                                                <span className="flex items-center text-xs font-medium text-gray-600 bg-gray-100 px-2 py-0.5 rounded-full">
                                                    <XCircle className="w-3 h-3 mr-1" /> Inactive
                                                </span>
                                            )}
                                        </div>
                                        <p className="text-sm text-gray-500 line-clamp-2 mb-4">
                                            {agent.system_prompt}
                                        </p>
                                    </div>
                                ))}
                            </div>
                        )}
                    </>
                ) : (
                    // FORM VIEW
                    <div className="max-w-3xl mx-auto">
                        <div className="flex items-center justify-between mb-8">
                            <h1 className="text-2xl font-bold text-gray-900 flex items-center">
                                <button onClick={() => setIsEditing(false)} className="mr-3 text-gray-400 hover:text-gray-600 transition tracking-normal font-normal text-base">
                                    &larr; Back
                                </button>
                                {currentAgent ? 'Edit AI Agent' : 'Create AI Agent'}
                            </h1>
                        </div>

                        <form onSubmit={handleSave} className="space-y-6">
                            {/* Basic Info */}
                            <div className="bg-white border border-gray-200 rounded-2xl shadow-sm p-6 space-y-5">
                                <h2 className="text-lg font-bold text-gray-900 border-b border-gray-100 pb-3">General Settings</h2>
                                
                                <div className="grid grid-cols-2 gap-5">
                                    <div className="col-span-2 sm:col-span-1">
                                        <label className="block text-sm font-medium text-gray-700 mb-1">Agent Name <span className="text-red-500">*</span></label>
                                        <input
                                            required
                                            type="text"
                                            value={name}
                                            onChange={e => setName(e.target.value)}
                                            placeholder="e.g. Sales Assistant"
                                            className="w-full px-4 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-brand-500 focus:border-brand-500 outline-none"
                                        />
                                    </div>
                                    <div className="col-span-2 sm:col-span-1 flex items-end pb-1">
                                        <label className="flex items-center cursor-pointer">
                                            <input
                                                type="checkbox"
                                                checked={status}
                                                onChange={e => setStatus(e.target.checked)}
                                                className="w-4 h-4 text-brand-600 bg-gray-100 border-gray-300 rounded focus:ring-brand-500"
                                            />
                                            <span className="ml-2 text-sm font-medium text-gray-700">Agent Active</span>
                                        </label>
                                    </div>
                                </div>

                                <div>
                                    <label className="block text-sm font-medium text-gray-700 mb-1">System Prompt</label>
                                    <p className="text-xs text-gray-500 mb-2">Define the personality and direct goal of the AI.</p>
                                    <textarea
                                        value={systemPrompt}
                                        onChange={e => setSystemPrompt(e.target.value)}
                                        rows={3}
                                        placeholder="You are a helpful customer support agent for our business..."
                                        className="w-full px-4 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-brand-500 focus:border-brand-500 outline-none resize-none"
                                    />
                                </div>
                            </div>

                            {/* Knowledge Base */}
                            <div className="bg-white border border-gray-200 rounded-2xl shadow-sm p-6 space-y-5">
                                <h2 className="text-lg font-bold text-gray-900 border-b border-gray-100 pb-3 flex items-center">
                                    Knowledge Base (Master Data)
                                </h2>
                                <div>
                                    <p className="text-xs text-gray-500 mb-2">Provide specific business facts, FAQs, pricing, or product details the AI should use to answer user queries.</p>
                                    <textarea
                                        value={knowledgeBase}
                                        onChange={e => setKnowledgeBase(e.target.value)}
                                        rows={8}
                                        placeholder="Our store hours are 9 AM to 5 PM Monday through Friday. We offer free shipping on orders over $50..."
                                        className="w-full px-4 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-brand-500 focus:border-brand-500 outline-none"
                                    />
                                </div>
                            </div>

                            {/* Integrations (Mocked for now) */}
                            <div className="bg-white border border-gray-200 rounded-2xl shadow-sm p-6 space-y-4">
                                <h2 className="text-lg font-bold text-gray-900 border-b border-gray-100 pb-3">Integrations</h2>
                                <p className="text-sm text-gray-500 mb-4">Connect third-party apps to give your AI more capabilities.</p>
                                
                                <div className="p-4 border border-gray-200 rounded-xl flex items-center justify-between bg-gray-50">
                                    <div className="flex items-center">
                                        <div className={`w-10 h-10 rounded-lg flex items-center justify-center mr-3 ${googleConnected ? 'bg-blue-100 text-blue-600' : 'bg-gray-200 text-gray-500'}`}>
                                            <Calendar className="w-5 h-5" />
                                        </div>
                                        <div>
                                            <h4 className="font-medium text-gray-900">Google Calendar</h4>
                                            <p className="text-xs text-gray-500">Allow AI to check availability and book meetings.</p>
                                        </div>
                                    </div>
                                    <button
                                        type="button"
                                        onClick={() => {
                                            if (!googleConnected) {
                                                alert("OAuth Mock: Google Calendar Connected!");
                                            }
                                            setGoogleConnected(!googleConnected);
                                        }}
                                        className={`px-3 py-1.5 rounded-lg text-sm font-medium transition ${
                                            googleConnected 
                                                ? 'bg-gray-200 text-gray-700 hover:bg-gray-300' 
                                                : 'bg-white border border-gray-300 text-gray-700 hover:bg-gray-50 shadow-sm'
                                        }`}
                                    >
                                        {googleConnected ? 'Disconnect' : 'Connect Account'}
                                    </button>
                                </div>
                            </div>

                            {/* Submit */}
                            <div className="flex justify-end pt-4 pb-12">
                                <button
                                    type="button"
                                    onClick={() => setIsEditing(false)}
                                    className="px-6 py-2.5 mr-3 text-gray-700 font-medium hover:bg-gray-100 rounded-lg transition"
                                >
                                    Cancel
                                </button>
                                <button
                                    type="submit"
                                    className="px-6 py-2.5 bg-brand-600 hover:bg-brand-700 text-white font-medium rounded-lg shadow-sm transition"
                                >
                                    Save AI Agent
                                </button>
                            </div>
                        </form>
                    </div>
                )}
            </div>
        </div>
    );
}

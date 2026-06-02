'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import Link from 'next/link';
import api from '@/lib/api';
import ThemeToggle from '@/components/ThemeToggle';
import GoogleSignInButton from '@/components/GoogleSignInButton';

export default function Register() {
    const router = useRouter();
    const [formData, setFormData] = useState({
        workspaceName: '',
        name: '',
        email: '',
        password: ''
    });
    const [error, setError] = useState('');
    const [loading, setLoading] = useState(false);

    const handleSubmit = async (e: React.FormEvent) => {
        e.preventDefault();
        setError('');
        setLoading(true);

        try {
            const res = await api.post('/auth/register', formData);

            localStorage.setItem('token', res.data.token);
            localStorage.setItem('agent', JSON.stringify(res.data.agent));
            localStorage.setItem('workspace', JSON.stringify(res.data.workspace));

            router.push('/onboarding');
        } catch (err: any) {
            setError(err.response?.data?.error || 'Registration failed');
        } finally {
            setLoading(false);
        }
    };

    const handleChange = (e: React.ChangeEvent<HTMLInputElement>) => {
        setFormData(prev => ({ ...prev, [e.target.name]: e.target.value }));
    };

    return (
        <div className="min-h-screen flex items-center justify-center p-4 bg-surface-muted relative">
            <div className="absolute top-4 right-4">
                <ThemeToggle />
            </div>
            <div className="max-w-md w-full bg-surface rounded-2xl shadow-soft p-8 border border-surface-border">
                <div className="text-center mb-8">
                    <div className="w-12 h-12 rounded-xl bg-brand-500 mx-auto mb-4 flex items-center justify-center shadow-soft">
                        <span className="text-white font-bold">SC</span>
                    </div>
                    <h2 className="text-2xl font-semibold text-ink">Get Started</h2>
                    <p className="text-ink-soft mt-1 text-sm">Create your unique AI WhatsApp workspace</p>
                </div>

                {error && (
                    <div className="bg-red-50 text-red-600 p-3 rounded-lg mb-6 text-sm border border-red-100 text-center">
                        {error}
                    </div>
                )}

                <form onSubmit={handleSubmit} className="space-y-4">
                    <div>
                        <label className="block text-sm font-medium text-ink-muted mb-1.5">Workspace Name</label>
                        <input
                            name="workspaceName"
                            type="text"
                            required
                            placeholder="e.g. My Agency"
                            className="w-full px-4 py-2.5 bg-surface border border-surface-border rounded-lg focus:ring-2 focus:ring-brand-200 focus:border-brand-400 focus:outline-none text-ink transition-colors placeholder:text-ink-faint"
                            value={formData.workspaceName}
                            onChange={handleChange}
                        />
                    </div>
                    <div>
                        <label className="block text-sm font-medium text-ink-muted mb-1.5">Full Name</label>
                        <input
                            name="name"
                            type="text"
                            required
                            placeholder="John Doe"
                            className="w-full px-4 py-2.5 bg-surface border border-surface-border rounded-lg focus:ring-2 focus:ring-brand-200 focus:border-brand-400 focus:outline-none text-ink transition-colors placeholder:text-ink-faint"
                            value={formData.name}
                            onChange={handleChange}
                        />
                    </div>
                    <div>
                        <label className="block text-sm font-medium text-ink-muted mb-1.5">Email Address</label>
                        <input
                            name="email"
                            type="email"
                            required
                            placeholder="name@company.com"
                            className="w-full px-4 py-2.5 bg-surface border border-surface-border rounded-lg focus:ring-2 focus:ring-brand-200 focus:border-brand-400 focus:outline-none text-ink transition-colors placeholder:text-ink-faint"
                            value={formData.email}
                            onChange={handleChange}
                        />
                    </div>
                    <div>
                        <label className="block text-sm font-medium text-ink-muted mb-1.5">Secure Password</label>
                        <input
                            name="password"
                            type="password"
                            required
                            minLength={8}
                            placeholder="••••••••"
                            className="w-full px-4 py-2.5 bg-surface border border-surface-border rounded-lg focus:ring-2 focus:ring-brand-200 focus:border-brand-400 focus:outline-none text-ink transition-colors placeholder:text-ink-faint"
                            value={formData.password}
                            onChange={handleChange}
                        />
                    </div>
                    <button
                        type="submit"
                        disabled={loading}
                        className="w-full py-2.5 px-4 bg-brand-500 hover:bg-brand-600 text-white font-semibold rounded-lg shadow-soft transition-colors disabled:opacity-50 mt-2"
                    >
                        {loading ? 'Setting up...' : 'Create Workspace'}
                    </button>
                </form>

                <div className="my-6 flex items-center gap-3">
                    <div className="flex-1 h-px bg-surface-border" />
                    <span className="text-xs text-ink-soft uppercase tracking-wide">or</span>
                    <div className="flex-1 h-px bg-surface-border" />
                </div>

                <GoogleSignInButton
                    redirectTo="/onboarding"
                    workspaceName={formData.workspaceName}
                    onError={setError}
                />

                <p className="mt-8 text-center text-sm text-ink-soft">
                    Already have a workspace? <Link href="/login" className="text-brand-600 hover:text-brand-700 font-medium hover:underline">Sign In</Link>
                </p>
            </div>
        </div>
    );
}

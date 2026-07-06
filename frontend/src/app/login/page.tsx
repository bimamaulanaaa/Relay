'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import Link from 'next/link';
import api from '@/lib/api';
import ThemeToggle from '@/components/ThemeToggle';
import GoogleSignInButton from '@/components/GoogleSignInButton';

export default function Login() {
    const router = useRouter();
    const [email, setEmail] = useState('');
    const [password, setPassword] = useState('');
    const [error, setError] = useState('');
    const [loading, setLoading] = useState(false);

    const handleSubmit = async (e: React.FormEvent) => {
        e.preventDefault();
        setError('');
        setLoading(true);

        try {
            const res = await api.post('/auth/login', { email, password });

            localStorage.setItem('token', res.data.token);
            localStorage.setItem('agent', JSON.stringify(res.data.agent));
            localStorage.setItem('workspace', JSON.stringify(res.data.workspace));

            router.push('/inbox');
        } catch (err: any) {
            setError(err.response?.data?.error || 'Failed to login');
        } finally {
            setLoading(false);
        }
    };

    return (
        <div className="min-h-screen flex items-center justify-center p-4 bg-surface-muted relative">
            <div className="absolute top-4 right-4">
                <ThemeToggle />
            </div>
            <div className="max-w-md w-full bg-surface rounded-2xl shadow-soft p-8 border border-surface-border">
                <div className="text-center mb-8">
                    <div className="w-12 h-12 rounded-xl bg-white mx-auto mb-4 flex items-center justify-center shadow-soft overflow-hidden">
                        {/* eslint-disable-next-line @next/next/no-img-element */}
                        <img src="/logo.png" alt="Relay" className="w-full h-full object-cover scale-150" />
                    </div>
                    <h2 className="text-2xl font-semibold text-ink">Sign In</h2>
                    <p className="text-ink-soft mt-1 text-sm">Welcome back to Relay</p>
                </div>

                {error && (
                    <div className="bg-red-50 text-red-600 p-3 rounded-lg mb-6 text-sm border border-red-100 text-center">
                        {error}
                    </div>
                )}

                <form onSubmit={handleSubmit} className="space-y-5">
                    <div>
                        <label className="block text-sm font-medium text-ink-muted mb-1.5">Email Address</label>
                        <input
                            type="email"
                            required
                            className="w-full px-4 py-2.5 bg-surface border border-surface-border rounded-lg focus:ring-2 focus:ring-brand-200 focus:border-brand-400 focus:outline-none text-ink transition-colors"
                            value={email}
                            onChange={(e) => setEmail(e.target.value)}
                        />
                    </div>
                    <div>
                        <label className="block text-sm font-medium text-ink-muted mb-1.5">Password</label>
                        <input
                            type="password"
                            required
                            className="w-full px-4 py-2.5 bg-surface border border-surface-border rounded-lg focus:ring-2 focus:ring-brand-200 focus:border-brand-400 focus:outline-none text-ink transition-colors"
                            value={password}
                            onChange={(e) => setPassword(e.target.value)}
                        />
                    </div>
                    <button
                        type="submit"
                        disabled={loading}
                        className="w-full py-2.5 px-4 bg-brand-500 hover:bg-brand-600 text-white font-semibold rounded-lg shadow-soft transition-colors disabled:opacity-50"
                    >
                        {loading ? 'Authenticating...' : 'Sign In'}
                    </button>
                </form>

                <div className="my-6 flex items-center gap-3">
                    <div className="flex-1 h-px bg-surface-border" />
                    <span className="text-xs text-ink-soft uppercase tracking-wide">or</span>
                    <div className="flex-1 h-px bg-surface-border" />
                </div>

                <GoogleSignInButton redirectTo="/inbox" onError={setError} />

                <p className="mt-8 text-center text-sm text-ink-soft">
                    Don't have a workspace? <Link href="/register" className="text-brand-600 hover:text-brand-700 font-medium hover:underline">Create one</Link>
                </p>
            </div>
        </div>
    );
}

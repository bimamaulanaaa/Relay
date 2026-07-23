import Link from 'next/link';
import ThemeToggle from '@/components/ThemeToggle';

export default function Home() {
    return (
        <div className="min-h-screen bg-surface-muted flex flex-col justify-center items-center p-4 relative">
            <div className="absolute top-4 right-4">
                <ThemeToggle />
            </div>
            <div className="max-w-md w-full bg-surface rounded-2xl shadow-soft overflow-hidden border border-surface-border">
                <div className="bg-gradient-to-br from-brand-500 to-brand-600 p-10 text-center">
                    <div className="w-16 h-16 rounded-2xl bg-white mx-auto mb-4 flex items-center justify-center shadow-soft overflow-hidden">
                        {/* eslint-disable-next-line @next/next/no-img-element */}
                        <img src="/logo.png" alt="Relay" className="w-full h-full object-cover scale-150" />
                    </div>
                    <h1 className="text-4xl font-bold text-white mb-2 tracking-tight">Relay</h1>
                    <p className="text-brand-50 font-medium">AI Customer Conversations</p>
                </div>

                <div className="p-10 space-y-8">
                    <p className="text-ink-muted text-center leading-relaxed">
                        Reply to every customer in seconds. Relay&apos;s AI handles the routine and hands off to your team when it matters.
                    </p>

                    <div className="space-y-3">
                        <Link
                            href="/login"
                            className="block w-full py-3.5 px-6 bg-brand-500 hover:bg-brand-600 text-white text-center font-semibold rounded-xl shadow-soft transition-colors"
                        >
                            Sign In to Workspace
                        </Link>
                        <Link
                            href="/register"
                            className="block w-full py-3.5 px-6 bg-surface border border-surface-border hover:bg-surface-muted text-ink text-center font-semibold rounded-xl transition-colors"
                        >
                            Create New Workspace
                        </Link>
                    </div>
                </div>
            </div>

            <footer className="mt-6 flex items-center gap-4 text-sm text-ink-faint">
                <Link href="/privacy" className="hover:text-brand-600 transition-colors">Privacy Policy</Link>
                <span aria-hidden>·</span>
                <Link href="/terms" className="hover:text-brand-600 transition-colors">Terms of Service</Link>
            </footer>
        </div>
    );
}

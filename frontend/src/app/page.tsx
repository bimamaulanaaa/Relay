import Link from 'next/link';
import { Fraunces, Hanken_Grotesk } from 'next/font/google';
import ThemeToggle from '@/components/ThemeToggle';
import { checkoutDestination, withNext } from '@/lib/nextPath';

// Public marketing homepage for Relay — the app's front door (/), kept separate
// from the authenticated app so visitors (and Google's OAuth branding review)
// see a real, self-describing product homepage, not a bare login screen.
//
// Aesthetic: refined editorial — a characterful serif display (Fraunces) paired
// with a clean grotesque body (Hanken Grotesk), calm on-brand blue, soft
// atmospheric glows, a faint dot grid, and a staggered page-load reveal. Fonts
// are scoped to this page so the rest of the app is untouched.

const display = Fraunces({ subsets: ['latin'], weight: ['400', '500', '600'], display: 'swap' });
const sans = Hanken_Grotesk({ subsets: ['latin'], weight: ['400', '500', '600', '700'], display: 'swap' });

const features = [
    {
        title: 'Answers in seconds',
        body: 'An AI agent replies to every WhatsApp message the moment it lands — in your business’s voice, day or night.',
    },
    {
        title: 'Grounded in your facts',
        body: 'Upload your catalogue, prices and FAQs. Relay answers from your knowledge base, never from thin air.',
    },
    {
        title: 'Hands off to humans',
        body: 'Routine handled automatically; the moment a real person is needed, the conversation slides to your team.',
    },
    {
        title: 'One shared inbox',
        body: 'Your whole team works every customer chat from a single, live WhatsApp inbox.',
    },
];

const steps = [
    { n: '01', title: 'Connect WhatsApp', body: 'Scan one QR code to link your business number.' },
    { n: '02', title: 'Train your agent', body: 'Add your knowledge and set the tone — no code.' },
    { n: '03', title: 'Go live', body: 'Relay starts replying automatically. You stay in control.' },
];

// Plan prices mirror backend/internal/billing/plans.go. Kept on the public
// homepage (not behind login) so the pricing is visible to anyone — including
// payment-gateway review.
const plans = [
    {
        id: 'starter', name: 'Starter', price: 'Rp 0', period: '/month',
        tagline: 'Try Relay with your personal WhatsApp.',
        features: ['1 WhatsApp number', '1 AI agent', '100 conversations / month'],
        featured: false,
    },
    {
        id: 'pro', name: 'Pro', price: 'Rp 19.000', period: '/month',
        tagline: 'For small businesses running 1–3 numbers.',
        features: ['3 WhatsApp numbers', '5 AI agents', '2,000 conversations / month', 'Voice cloning', 'Tools & Google integrations'],
        featured: true,
    },
    {
        id: 'business', name: 'Business', price: 'Rp 49.000', period: '/month',
        tagline: 'For teams and multiple locations.',
        features: ['Unlimited WhatsApp numbers', 'Unlimited AI agents', 'Unlimited conversations', 'Everything in Pro'],
        featured: false,
    },
];

export default function Home() {
    return (
        <div className={`${sans.className} min-h-screen bg-surface text-ink flex flex-col overflow-x-hidden`}>
            {/* Nav */}
            <header className="sticky top-0 z-30 border-b border-surface-border/70 bg-surface/70 backdrop-blur-md">
                <nav className="max-w-6xl mx-auto px-6 h-16 flex items-center justify-between">
                    <div className="flex items-center gap-2.5">
                        <span className="w-8 h-8 rounded-lg overflow-hidden bg-surface-muted flex items-center justify-center ring-1 ring-surface-border">
                            {/* eslint-disable-next-line @next/next/no-img-element */}
                            <img src="/logo.png" alt="Relay logo" className="w-full h-full object-cover scale-150" />
                        </span>
                        <span className={`${display.className} font-semibold tracking-tight text-xl`}>Relay</span>
                    </div>
                    <div className="flex items-center gap-1 sm:gap-3">
                        <a href="#pricing" className="hidden sm:inline-block px-4 py-2 text-sm font-medium text-ink-muted hover:text-ink transition-colors">Pricing</a>
                        <ThemeToggle />
                        <Link href="/login" className="hidden sm:inline-block px-4 py-2 text-sm font-medium text-ink-muted hover:text-ink transition-colors">
                            Sign in
                        </Link>
                        <Link href="/register" className="px-4 py-2 text-sm font-semibold bg-ink text-surface rounded-full hover:opacity-90 transition-opacity">
                            Get started
                        </Link>
                    </div>
                </nav>
            </header>

            {/* Hero */}
            <section className="relative">
                {/* atmosphere */}
                <div aria-hidden className="pointer-events-none absolute inset-0 overflow-hidden">
                    <div className="absolute -top-24 left-1/2 -translate-x-1/2 w-[46rem] h-[46rem] rounded-full bg-brand-500/10 blur-3xl" />
                    <div className="absolute top-40 -right-40 w-[28rem] h-[28rem] rounded-full bg-brand-400/10 blur-3xl" />
                    <div className="absolute inset-0 text-surface-border/60 [background-image:radial-gradient(currentColor_1px,transparent_1px)] [background-size:26px_26px] [mask-image:radial-gradient(ellipse_60%_50%_at_50%_0%,black,transparent_75%)]" />
                </div>

                <div className="relative max-w-6xl mx-auto px-6 pt-20 pb-16 grid lg:grid-cols-[1.05fr_.95fr] gap-12 items-center">
                    {/* copy */}
                    <div>
                        <span className="relay-rise inline-flex items-center gap-2 px-3 py-1 mb-6 text-xs font-medium rounded-full bg-surface-muted border border-surface-border text-ink-soft" style={{ animationDelay: '0ms' }}>
                            <span className="w-1.5 h-1.5 rounded-full bg-brand-500" />
                            AI customer conversations for WhatsApp
                        </span>
                        <h1 className={`${display.className} relay-rise text-[2.7rem] sm:text-6xl font-semibold tracking-tight leading-[1.02]`} style={{ animationDelay: '80ms' }}>
                            Every customer,<br />
                            <span className="italic text-brand-500">answered</span> in seconds.
                        </h1>
                        <p className="relay-rise mt-6 text-lg text-ink-muted max-w-xl leading-relaxed" style={{ animationDelay: '160ms' }}>
                            Relay is a WhatsApp CRM with an AI agent that auto-replies to your customers
                            from your own knowledge base — and quietly hands off to your team when a human
                            is needed.
                        </p>
                        <div className="relay-rise mt-9 flex flex-col sm:flex-row items-stretch sm:items-center gap-3" style={{ animationDelay: '240ms' }}>
                            <Link href="/register" className="px-7 py-3.5 text-center font-semibold bg-brand-500 hover:bg-brand-600 text-white rounded-full shadow-soft transition-colors">
                                Start free
                            </Link>
                            <Link href="/login" className="px-7 py-3.5 text-center font-semibold bg-surface border border-surface-border hover:bg-surface-muted rounded-full transition-colors">
                                Sign in to workspace
                            </Link>
                        </div>
                        <p className="relay-rise mt-4 text-sm text-ink-faint" style={{ animationDelay: '320ms' }}>
                            Free Starter plan · no card required.
                        </p>
                    </div>

                    {/* product motif: a live chat exchange */}
                    <div className="relay-rise" style={{ animationDelay: '360ms' }}>
                        <div className="relative mx-auto w-full max-w-sm rounded-3xl border border-surface-border bg-surface shadow-soft p-5">
                            <div className="flex items-center justify-between pb-4 border-b border-surface-border">
                                <div className="flex items-center gap-2.5">
                                    <span className="w-9 h-9 rounded-full bg-brand-500/15 flex items-center justify-center text-brand-600 font-semibold text-sm">R</span>
                                    <div className="leading-tight">
                                        <div className="text-sm font-semibold">Relay AI</div>
                                        <div className="text-xs text-brand-500 flex items-center gap-1">
                                            <span className="w-1.5 h-1.5 rounded-full bg-brand-500" /> online
                                        </div>
                                    </div>
                                </div>
                                <span className="text-xs text-ink-faint">now</span>
                            </div>

                            <div className="space-y-3 pt-4">
                                <div className="max-w-[80%] rounded-2xl rounded-tl-sm bg-surface-muted border border-surface-border px-3.5 py-2.5 text-sm">
                                    Halo, ukuran 42 masih ada stok?
                                </div>
                                <div className="ml-auto max-w-[85%] rounded-2xl rounded-tr-sm bg-brand-500 text-white px-3.5 py-2.5 text-sm shadow-soft">
                                    Halo! Ukuran 42 ready 3 pasang 👟 Mau saya bantu buatkan pesanannya?
                                </div>
                                <div className="flex items-center gap-1.5 pl-1 pt-1 text-xs text-ink-faint">
                                    <span className="w-1.5 h-1.5 rounded-full bg-ink-faint animate-pulse" />
                                    replied automatically · 1.8s
                                </div>
                            </div>
                        </div>
                    </div>
                </div>
            </section>

            {/* Features */}
            <section className="max-w-6xl mx-auto px-6 py-16 w-full">
                <h2 className={`${display.className} text-sm font-medium uppercase tracking-[0.2em] text-ink-faint mb-8`}>
                    What Relay does
                </h2>
                <div className="grid sm:grid-cols-2 gap-px bg-surface-border rounded-3xl overflow-hidden border border-surface-border">
                    {features.map(f => (
                        <div key={f.title} className="group bg-surface p-8 hover:bg-surface-muted transition-colors">
                            <h3 className={`${display.className} text-xl font-semibold mb-2`}>{f.title}</h3>
                            <p className="text-ink-muted leading-relaxed">{f.body}</p>
                        </div>
                    ))}
                </div>
            </section>

            {/* How it works */}
            <section className="max-w-6xl mx-auto px-6 py-16 w-full">
                <h2 className={`${display.className} text-3xl sm:text-4xl font-semibold tracking-tight mb-12 max-w-lg`}>
                    Live in three steps.
                </h2>
                <div className="grid sm:grid-cols-3 gap-8">
                    {steps.map(s => (
                        <div key={s.n} className="border-t border-ink/10 pt-5">
                            <div className={`${display.className} text-brand-500 text-2xl font-semibold mb-3`}>{s.n}</div>
                            <h3 className="font-semibold text-lg mb-1">{s.title}</h3>
                            <p className="text-ink-muted leading-relaxed">{s.body}</p>
                        </div>
                    ))}
                </div>
            </section>

            {/* Pricing */}
            <section id="pricing" className="max-w-6xl mx-auto px-6 py-16 w-full scroll-mt-20">
                <h2 className={`${display.className} text-3xl sm:text-4xl font-semibold tracking-tight mb-3`}>Simple pricing.</h2>
                <p className="text-ink-muted mb-12 max-w-lg">Start free, upgrade as you grow. Prices in IDR, billed monthly. Cancel anytime.</p>
                <div className="grid md:grid-cols-3 gap-6">
                    {plans.map(p => (
                        <div key={p.name} className={`rounded-3xl border p-8 flex flex-col ${p.featured ? 'border-brand-500 bg-brand-500/5 ring-1 ring-brand-500/30' : 'border-surface-border bg-surface-muted'}`}>
                            {p.featured && <span className="self-start px-3 py-1 mb-4 text-xs font-semibold rounded-full bg-brand-500 text-white">Most popular</span>}
                            <h3 className={`${display.className} text-2xl font-semibold`}>{p.name}</h3>
                            <p className="text-sm text-ink-muted mt-1 mb-5 min-h-[2.5rem]">{p.tagline}</p>
                            <div className="flex items-baseline gap-1.5 mb-6">
                                <span className={`${display.className} text-4xl font-semibold`}>{p.price}</span>
                                <span className="text-ink-faint text-sm">{p.period}</span>
                            </div>
                            <ul className="space-y-2.5 mb-8 flex-1">
                                {p.features.map(f => (
                                    <li key={f} className="flex items-start gap-2 text-sm text-ink-muted">
                                        <span className="text-brand-500 font-bold mt-0.5" aria-hidden>✓</span> {f}
                                    </li>
                                ))}
                            </ul>
                            <Link
                                href={p.id === 'starter' ? '/register' : withNext('/login', checkoutDestination(p.id))}
                                className={`text-center px-6 py-3 rounded-full font-semibold transition-colors ${p.featured ? 'bg-brand-500 hover:bg-brand-600 text-white shadow-soft' : 'bg-surface border border-surface-border hover:bg-surface-muted text-ink'}`}
                            >
                                {p.id === 'starter' ? 'Start free' : `Choose ${p.name}`}
                            </Link>
                        </div>
                    ))}
                </div>
            </section>

            {/* CTA */}
            <section className="max-w-6xl mx-auto px-6 py-16 w-full">
                <div className="relative overflow-hidden rounded-3xl bg-ink text-surface px-8 py-16 sm:py-20 text-center">
                    <div aria-hidden className="pointer-events-none absolute -top-20 left-1/2 -translate-x-1/2 w-[36rem] h-[36rem] rounded-full bg-brand-500/25 blur-3xl" />
                    <div className="relative">
                        <h2 className={`${display.className} text-3xl sm:text-4xl font-semibold tracking-tight`}>
                            Let AI handle the replies.
                        </h2>
                        <p className="mt-3 text-surface/70 max-w-xl mx-auto">
                            Set up your agent and connect WhatsApp in minutes.
                        </p>
                        <Link href="/register" className="inline-block mt-8 px-8 py-3.5 font-semibold bg-brand-500 hover:bg-brand-600 text-white rounded-full shadow-soft transition-colors">
                            Create your workspace
                        </Link>
                    </div>
                </div>
            </section>

            {/* Footer */}
            <footer className="mt-auto border-t border-surface-border">
                <div className="max-w-6xl mx-auto px-6 py-8 flex flex-col sm:flex-row items-center justify-between gap-4 text-sm text-ink-faint">
                    <div className="flex items-center gap-2">
                        <span className={`${display.className} font-semibold text-ink-muted`}>Relay</span>
                        <span>· AI customer conversations</span>
                    </div>
                    <div className="flex flex-wrap items-center gap-x-5 gap-y-1">
                        <Link href="/privacy" className="hover:text-brand-600 transition-colors">Privacy</Link>
                        <Link href="/terms" className="hover:text-brand-600 transition-colors">Terms</Link>
                        <Link href="/refund" className="hover:text-brand-600 transition-colors">Refund</Link>
                        <Link href="/faq" className="hover:text-brand-600 transition-colors">FAQ</Link>
                        <Link href="/contact" className="hover:text-brand-600 transition-colors">Contact</Link>
                    </div>
                </div>
            </footer>
        </div>
    );
}

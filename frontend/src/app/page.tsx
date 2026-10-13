import Link from 'next/link';
import { Check } from 'lucide-react';
import ThemeToggle from '@/components/ThemeToggle';
import LanguageSwitcher from '@/components/LanguageSwitcher';
import { Logo } from '@/components/Logo';
import {
    Avatar,
    Card,
    CardBody,
    CardHeader,
    ChatBubble,
    ChatDayDivider,
    Notice,
    buttonClasses,
    linkClasses,
} from '@/components/ui';
import { checkoutDestination, withNext } from '@/lib/nextPath';
import { getFormatters, getT } from '@/lib/i18n/server';
import type { TKey } from '@/lib/i18n/types';
import { cn } from '@/lib/utils';

// Public marketing homepage for Relay: the app's front door (/), kept separate
// from the authenticated app so visitors (and Google's OAuth branding review)
// see a real, self-describing product homepage, not a bare login screen.
// It follows DESIGN.md like every other page: one typeface (from the root
// layout), tokens only, flat bordered cards, one primary action per section.

// Contact facts shown in the trust section. They mirror the constants in
// src/app/contact/page.tsx (the legal pages' source of truth); keep them in sync.
const ADDRESS = 'Jl. Suka Makmur No. 30 LK V, Medan, Sumatera Utara 20146';
const PHONE_DISPLAY = '+62 851-3563-7931';
const WHATSAPP = '6285135637931';

// The example thread uses the QA fixture names (DESIGN.md §8). Names are user
// content, so they are not translated.
const DEMO_CONTACT = 'Budi Santoso';
const DEMO_CHANNEL = 'CS Toko Sinar Jaya';
const DEMO_AGENT = 'Sinar CS';

const steps = ['connect', 'knowledge', 'replies', 'team'] as const;

const footerLinks: { href: string; key: TKey<'common'> }[] = [
    { href: '/privacy', key: 'links.privacy' },
    { href: '/terms', key: 'links.terms' },
    { href: '/refund', key: 'links.refund' },
    { href: '/faq', key: 'links.faq' },
    { href: '/contact', key: 'links.contact' },
];

// A plan line is a key plus, for numeric limits, the count that picks the
// plural form; the number itself is formatted per locale at render time.
type PlanFeature = { key: TKey<'home'>; count?: number };

// Plan prices and limits mirror backend/internal/billing/plans.go. Kept on the
// public homepage (not behind login) so the pricing is visible to anyone,
// including payment-gateway review. Tool integrations aren't shipped yet
// (src/lib/features.ts), so they don't appear here at all; the app shows them
// as "coming soon" (DESIGN.md §8, "Honest claims only").
const plans: {
    id: 'starter' | 'pro' | 'business';
    name: string;
    priceIdr: number;
    features: PlanFeature[];
}[] = [
    {
        id: 'starter', name: 'Starter', priceIdr: 0,
        features: [
            { key: 'pricing.limits.numbers', count: 1 },
            { key: 'pricing.limits.agents', count: 1 },
            { key: 'pricing.limits.conversations', count: 100 },
        ],
    },
    {
        id: 'pro', name: 'Pro', priceIdr: 19_000,
        features: [
            { key: 'pricing.limits.numbers', count: 3 },
            { key: 'pricing.limits.agents', count: 5 },
            { key: 'pricing.limits.conversations', count: 2000 },
            { key: 'pricing.limits.routing' },
        ],
    },
    {
        id: 'business', name: 'Business', priceIdr: 49_000,
        features: [
            { key: 'pricing.limits.unlimitedNumbers' },
            { key: 'pricing.limits.unlimitedAgents' },
            { key: 'pricing.limits.unlimitedConversations' },
            { key: 'pricing.limits.everythingInPro' },
        ],
    },
];

export default async function Home() {
    const t = await getT('home');
    const tc = await getT('common');
    const { formatCurrency, formatDate, formatNumber } = await getFormatters();

    // Fixed clock times for the example thread, formatted per locale (09.12 / 09:12 AM).
    const demoTime = (hour: number, minute: number) =>
        formatDate(Date.UTC(2026, 0, 1, hour, minute), { hour: '2-digit', minute: '2-digit', timeZone: 'UTC' });

    return (
        <div className="flex min-h-screen flex-col bg-surface-muted text-ink">
            <header className="border-b bg-surface">
                <div className="mx-auto flex h-14 max-w-6xl items-center justify-between gap-4 px-4 sm:px-6">
                    <Link href="/" aria-label="Relay" className="rounded-badge focus-ring">
                        <Logo variant="lockup" size={28} decorative />
                    </Link>
                    <div className="flex items-center gap-2">
                        <nav aria-label={t('nav.label')} className="flex items-center gap-1">
                            <a href="#pricing" className={cn(buttonClasses({ variant: 'ghost' }), 'hidden sm:inline-flex')}>
                                {t('nav.pricing')}
                            </a>
                            <Link href="/login" className={buttonClasses({ variant: 'ghost' })}>
                                {t('nav.signIn')}
                            </Link>
                        </nav>
                        <LanguageSwitcher />
                        <ThemeToggle />
                    </div>
                </div>
            </header>

            <main className="flex-1">
                {/* Hero: what Relay is, one action, and the product as the owner sees it. */}
                <section className="mx-auto grid max-w-6xl items-start gap-12 px-4 py-12 sm:px-6 lg:grid-cols-2">
                    {/* Top-anchored next to the taller example, so the headline is read first and the
                        action stays high on the screen. Signing in has its own link in the header,
                        so the hero keeps one action. */}
                    <div className="max-w-xl lg:pt-12">
                        <h1 className="text-3xl font-semibold text-ink sm:text-4xl">{t('hero.title')}</h1>
                        <p className="mt-4 text-base text-ink-muted">{t('hero.body')}</p>
                        <div className="mt-8">
                            <Link href="/register" className={cn(buttonClasses({ variant: 'primary' }), 'w-full sm:w-auto')}>
                                {t('hero.signUp')}
                            </Link>
                        </div>
                        <p className="mt-4 text-sm text-ink-soft">{t('hero.note')}</p>
                    </div>

                    {/* Below lg the example sits under the copy; capped so the bubbles keep a chat's proportions on tablets. */}
                    <figure className="w-full min-w-0 max-w-xl lg:max-w-none">
                        <div className="overflow-hidden rounded-card border bg-surface">
                            {/* PanelHeader's look, without its heading element: the contact's
                                name in an example shouldn't appear in the page's heading outline. */}
                            <div className="flex h-14 items-center gap-3 border-b bg-surface px-4">
                                <Avatar name={DEMO_CONTACT} size={32} />
                                <div className="min-w-0 flex-1">
                                    <p className="truncate text-base font-semibold text-ink">{DEMO_CONTACT}</p>
                                    <p className="truncate text-xs text-ink-soft">{DEMO_CHANNEL}</p>
                                </div>
                            </div>
                            <div className="bg-surface-muted px-4 py-4">
                                <ChatDayDivider label={t('demo.today')} />
                                <ChatBubble className="mt-2" direction="in" time={demoTime(9, 12)}>
                                    {t('demo.messages.question')}
                                </ChatBubble>
                                <ChatBubble
                                    className="mt-4"
                                    direction="out"
                                    sender={{ kind: 'ai', agent: DEMO_AGENT }}
                                    time={demoTime(9, 12)}
                                >
                                    {t('demo.messages.answer', { price: formatCurrency(385_000) })}
                                </ChatBubble>
                                <ChatBubble className="mt-4" direction="in" time={demoTime(9, 15)}>
                                    {t('demo.messages.orderStatus')}
                                </ChatBubble>
                                <p className="mt-4 text-center text-xs text-ink-soft">{t('demo.handoff')}</p>
                                <ChatBubble
                                    className="mt-4"
                                    direction="out"
                                    sender={{ kind: 'team', label: t('demo.team') }}
                                    time={demoTime(9, 21)}
                                >
                                    {t('demo.messages.reply')}
                                </ChatBubble>
                            </div>
                        </div>
                        <figcaption className="mt-3 text-sm text-ink-soft">{t('demo.caption')}</figcaption>
                    </figure>
                </section>

                {/* How it works: two columns until xl, where four fit without wrapping the titles. */}
                <section aria-labelledby="how-heading" className="border-t">
                    <div className="mx-auto max-w-6xl px-4 py-12 sm:px-6">
                        <h2 id="how-heading" className="text-2xl font-semibold text-ink">{t('steps.heading')}</h2>
                        <ol className="mt-8 grid gap-x-6 gap-y-8 sm:grid-cols-2 xl:grid-cols-4">
                            {steps.map((step, i) => (
                                <li key={step} className="border-t pt-4">
                                    <p className="text-sm text-ink-soft tabular-nums">{t('steps.step', { n: formatNumber(i + 1) })}</p>
                                    <h3 className="mt-1 text-base font-semibold text-ink">{t(`steps.items.${step}.title`)}</h3>
                                    <p className="mt-2 text-sm text-ink-muted">{t(`steps.items.${step}.body`)}</p>
                                </li>
                            ))}
                        </ol>
                    </div>
                </section>

                {/* Trust: the facts a careful owner asks before handing over their number. */}
                <section aria-labelledby="trust-heading" className="border-t">
                    {/* Heading beside the facts from xl; below that it sits on top (a third of
                        1024px wraps it onto three lines). The facts are capped at max-w-3xl so
                        their lines stay short enough to read at every width. */}
                    <div className="mx-auto grid max-w-6xl gap-8 px-4 py-12 sm:px-6 xl:grid-cols-3">
                        <div className="max-w-3xl">
                            <h2 id="trust-heading" className="text-2xl font-semibold text-ink">{t('trust.heading')}</h2>
                            <p className="mt-2 text-base text-ink-muted">{t('trust.intro')}</p>
                        </div>
                        <div className="max-w-3xl space-y-4 xl:col-span-2">
                            <Notice tone="warning" title={t('trust.whatsapp.title')}>
                                {t.rich('trust.whatsapp.body', {
                                    terms: chunks => <Link href="/terms">{chunks}</Link>,
                                })}
                            </Notice>
                            <Card>
                                <dl className="divide-y">
                                    <div className="p-5">
                                        <dt className="text-sm font-semibold text-ink">{t('trust.data.title')}</dt>
                                        <dd className="mt-1 text-sm text-ink-muted">
                                            {t.rich('trust.data.body', {
                                                privacy: chunks => <Link href="/privacy" className={linkClasses}>{chunks}</Link>,
                                            })}
                                        </dd>
                                    </div>
                                    <div className="p-5">
                                        <dt className="text-sm font-semibold text-ink">{t('trust.ai.title')}</dt>
                                        <dd className="mt-1 text-sm text-ink-muted">{t('trust.ai.body')}</dd>
                                    </div>
                                    <div className="p-5">
                                        <dt className="text-sm font-semibold text-ink">{t('trust.contact.title')}</dt>
                                        <dd className="mt-1 text-sm text-ink-muted">
                                            {t.rich('trust.contact.body', {
                                                address: ADDRESS,
                                                phone: PHONE_DISPLAY,
                                                wa: chunks => (
                                                    <a
                                                        href={`https://wa.me/${WHATSAPP}`}
                                                        target="_blank"
                                                        rel="noopener noreferrer"
                                                        className={cn(linkClasses, 'whitespace-nowrap')}
                                                    >
                                                        {chunks}
                                                    </a>
                                                ),
                                                contact: chunks => <Link href="/contact" className={linkClasses}>{chunks}</Link>,
                                            })}
                                        </dd>
                                    </div>
                                </dl>
                            </Card>
                        </div>
                    </div>
                </section>

                {/* Pricing */}
                <section id="pricing" aria-labelledby="pricing-heading" className="scroll-mt-4 border-t">
                    <div className="mx-auto max-w-6xl px-4 py-12 sm:px-6">
                        <h2 id="pricing-heading" className="text-2xl font-semibold text-ink">{t('pricing.heading')}</h2>
                        <p className="mt-2 max-w-2xl text-base text-ink-muted">{t('pricing.intro')}</p>
                        {/* Side by side (from md), each card spans two subgrid rows (header, body),
                            so the prices line up even when one tagline wraps onto a second line. */}
                        <ul className="mt-8 grid gap-4 md:grid-cols-3">
                            {plans.map(p => (
                                <li key={p.id} className="md:row-span-2 md:grid md:grid-rows-subgrid md:gap-0">
                                    <Card className="flex h-full flex-col md:row-span-2 md:grid md:grid-rows-subgrid md:gap-0">
                                        <CardHeader as="h3" title={p.name} description={t(`pricing.plans.${p.id}.tagline`)} />
                                        <CardBody className="flex flex-1 flex-col">
                                            <p className="flex flex-wrap items-baseline gap-x-1">
                                                <span className="text-2xl font-semibold text-ink tabular-nums">
                                                    {p.priceIdr === 0 ? t('pricing.free') : formatCurrency(p.priceIdr)}
                                                </span>
                                                {p.priceIdr > 0 && <span className="text-sm text-ink-soft">{tc('units.perMonth')}</span>}
                                            </p>
                                            <ul className="mt-4 flex-1 space-y-2">
                                                {p.features.map(f => (
                                                    <li key={f.key} className="flex items-start gap-2 text-sm text-ink-muted">
                                                        <Check aria-hidden className="mt-0.5 size-4 shrink-0 text-ink-soft" />
                                                        <span>
                                                            {f.count === undefined
                                                                ? t(f.key)
                                                                : t(f.key, { count: f.count, shown: formatNumber(f.count) })}
                                                        </span>
                                                    </li>
                                                ))}
                                            </ul>
                                            <Link
                                                href={p.id === 'starter' ? '/register' : withNext('/login', checkoutDestination(p.id))}
                                                className={cn(
                                                    buttonClasses({ variant: p.id === 'starter' ? 'primary' : 'secondary', fullWidth: true }),
                                                    'mt-6',
                                                )}
                                            >
                                                {p.id === 'starter' ? t('pricing.signUp') : t('pricing.choose', { plan: p.name })}
                                            </Link>
                                        </CardBody>
                                    </Card>
                                </li>
                            ))}
                        </ul>
                    </div>
                </section>
            </main>

            <footer className="border-t bg-surface">
                <div className="mx-auto flex max-w-6xl flex-col gap-4 px-4 py-6 sm:px-6 lg:flex-row lg:items-center lg:justify-between">
                    <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
                        <Logo variant="lockup" size={24} />
                        <span className="text-sm text-ink-soft">{t('footer.tagline')}</span>
                    </div>
                    <nav aria-label={t('footer.label')}>
                        <ul className="flex flex-wrap gap-x-4 text-sm sm:gap-y-2">
                            {footerLinks.map(link => (
                                <li key={link.href}>
                                    <Link href={link.href} className="inline-flex min-h-11 items-center rounded-badge text-ink-soft transition-colors hover:text-ink focus-ring sm:min-h-0">
                                        {tc(link.key)}
                                    </Link>
                                </li>
                            ))}
                        </ul>
                    </nav>
                </div>
            </footer>
        </div>
    );
}

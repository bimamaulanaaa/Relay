import Link from 'next/link';
import type { ReactNode } from 'react';
import { Bot, Check, FileText, Globe, Scissors, SendHorizontal, ShoppingBag, UtensilsCrossed, Wrench } from 'lucide-react';
import ThemeToggle from '@/components/ThemeToggle';
import LanguageSwitcher from '@/components/LanguageSwitcher';
import { Logo } from '@/components/Logo';
import {
    Avatar,
    Badge,
    Card,
    CardBody,
    CardHeader,
    ChatBubble,
    ChatDayDivider,
    ListRow,
    StatusDot,
    buttonClasses,
    linkClasses,
} from '@/components/ui';
import { checkoutDestination, withNext } from '@/lib/nextPath';
import { getFormatters, getT } from '@/lib/i18n/server';
import type { Formatters, TKey, Translator } from '@/lib/i18n/types';
import { cn } from '@/lib/utils';

// Public marketing homepage for Relay: the app's front door (/), kept separate
// from the authenticated app so visitors (and Google's OAuth branding review)
// see a real, self-describing product homepage, not a bare login screen.
// It follows DESIGN.md like every other page: one typeface (from the root
// layout), tokens only, flat bordered cards, one primary action per section.
//
// The product is shown, not described: each mock below is built from the same
// primitives and labels as the real screen (inbox, agents, channels,
// dashboard), filled with example data and captioned as an example. Sections
// alternate between the page background and surface bands for rhythm, so no
// decoration is needed to tell them apart.

// Example data uses the QA fixture names (DESIGN.md §8). Names are user
// content, so they are not translated; the messages are.
const DEMO_CONTACT = 'Budi Santoso';
const DEMO_CHANNEL = 'CS Toko Sinar Jaya';
const DEMO_AGENT = 'Sinar CS';
// The documented example number (DESIGN.md §8), formatted the way the
// channels page shows numbers. It is both the owner's test number and the
// fallback number here, as it usually is for a one-person shop.
const DEMO_PHONE = '+62 812-3456-7890';

// Dashboard example: AI-only plus handed-over conversations add up to the
// total, as they do on the real card (backend/internal/dashboard).
const DEMO_STATS = { handled: 34, escalated: 18, outsideKnowledge: 12, couldNotAnswer: 6 };

const steps = ['connect', 'knowledge', 'replies', 'team'] as const;

const useCases = [
    { id: 'shop', Icon: ShoppingBag },
    { id: 'catering', Icon: UtensilsCrossed },
    { id: 'salon', Icon: Scissors },
    { id: 'workshop', Icon: Wrench },
] as const;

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

type HomeT = Translator<'home'>;
type CommonT = Translator<'common'>;

export default async function Home() {
    const t = await getT('home');
    const tc = await getT('common');
    const formatters = await getFormatters();
    const { formatCurrency, formatNumber } = formatters;

    return (
        <div className="flex min-h-screen flex-col bg-surface-muted text-ink">
            <header className="border-b bg-surface">
                <div className="mx-auto flex h-14 max-w-6xl items-center justify-between gap-4 px-4 sm:px-6">
                    <Link href="/" aria-label="Relay" className="rounded-badge focus-ring">
                        <Logo variant="lockup" size={28} decorative />
                    </Link>
                    <div className="flex items-center gap-2">
                        <nav aria-label={t('nav.label')} className="flex items-center gap-1">
                            <a href="#how" className={cn(buttonClasses({ variant: 'ghost' }), 'hidden md:inline-flex')}>
                                {t('nav.howItWorks')}
                            </a>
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
                {/* Hero: what Relay is and one action, then the product itself at full width.
                    Signing in has its own link in the header, so the hero keeps one action. */}
                <section className="mx-auto max-w-6xl px-4 pb-12 pt-12 sm:px-6 lg:pt-16">
                    <div className="max-w-3xl">
                        <h1 className="text-balance text-3xl font-semibold text-ink sm:text-4xl">{t('hero.title')}</h1>
                        <p className="mt-4 max-w-2xl text-base text-ink-muted">{t('hero.body')}</p>
                        <div className="mt-8">
                            <Link href="/register" className={cn(buttonClasses({ variant: 'primary' }), 'w-full sm:w-auto')}>
                                {t('hero.signUp')}
                            </Link>
                        </div>
                        <p className="mt-4 text-sm text-ink-soft">{t('hero.note')}</p>
                    </div>
                    <figure className="mt-10 lg:mt-12">
                        <DemoInbox t={t} formatters={formatters} />
                        <figcaption className="mt-3 max-w-3xl text-sm text-ink-soft">{t('demo.caption')}</figcaption>
                    </figure>
                </section>

                {/* How it works: two columns until xl, where four fit without wrapping the titles. */}
                <section id="how" aria-labelledby="how-heading" className="scroll-mt-4 border-t bg-surface">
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

                {/* Features: one row per product surface, text beside its screen from lg. */}
                <section aria-labelledby="features-heading" className="border-t">
                    <div className="mx-auto max-w-6xl px-4 py-12 sm:px-6">
                        <h2 id="features-heading" className="text-2xl font-semibold text-ink">{t('features.heading')}</h2>
                        <p className="mt-2 max-w-2xl text-base text-ink-muted">{t('features.intro')}</p>
                        <div className="mt-10 space-y-12 lg:space-y-16">
                            <FeatureRow
                                title={t('features.knowledge.title')}
                                body={t('features.knowledge.body')}
                                points={[
                                    t('features.knowledge.points.files'),
                                    t('features.knowledge.points.website'),
                                    t('features.knowledge.points.images'),
                                ]}
                                caption={t('features.knowledge.caption')}
                                mock={<AgentMock t={t} tc={tc} />}
                            />
                            <FeatureRow
                                mockFirst
                                title={t('features.testMode.title')}
                                body={t('features.testMode.body')}
                                points={[t('features.testMode.points.anytime'), t('features.testMode.points.fallback')]}
                                caption={t('features.testMode.caption')}
                                mock={<ChannelMock t={t} tc={tc} />}
                            />
                            <FeatureRow
                                title={t('features.dashboard.title')}
                                body={t('features.dashboard.body')}
                                points={[
                                    t('features.dashboard.points.reasons'),
                                    t('features.dashboard.points.replyTime'),
                                    t('features.dashboard.points.devices'),
                                ]}
                                caption={t('features.dashboard.caption')}
                                mock={<DashboardMock t={t} formatNumber={formatNumber} />}
                            />
                        </div>
                    </div>
                </section>

                {/* Kinds of business, each with a question its customers send. Illustrations, not customers.
                    Two columns at most: in four, the chat bubbles wrapped every two or three words. */}
                <section aria-labelledby="uses-heading" className="border-t bg-surface">
                    <div className="mx-auto max-w-6xl px-4 py-12 sm:px-6">
                        <h2 id="uses-heading" className="text-2xl font-semibold text-ink">{t('useCases.heading')}</h2>
                        <p className="mt-2 max-w-2xl text-base text-ink-muted">{t('useCases.intro')}</p>
                        <ul className="mt-8 grid gap-4 sm:grid-cols-2">
                            {useCases.map(({ id, Icon }) => (
                                <li key={id}>
                                    <Card className="h-full">
                                        <CardBody className="flex h-full flex-col">
                                            <h3 className="flex items-center gap-2 text-base font-semibold text-ink">
                                                <Icon aria-hidden className="size-4 shrink-0 text-ink-soft" />
                                                {t(`useCases.items.${id}.title`)}
                                            </h3>
                                            {/* A sliver of a chat thread: the question on the thread background. */}
                                            <div className="mt-4 rounded-card bg-surface-muted p-3">
                                                <ChatBubble direction="in" sender={{ kind: 'contact', label: t('useCases.customer') }}>
                                                    {t(`useCases.items.${id}.question`)}
                                                </ChatBubble>
                                            </div>
                                            <p className="mt-4 text-sm text-ink-muted">{t(`useCases.items.${id}.body`)}</p>
                                        </CardBody>
                                    </Card>
                                </li>
                            ))}
                        </ul>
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

                {/* Closing call to action: the safe first step (test mode), and where to ask questions. */}
                <section aria-labelledby="cta-heading" className="border-t bg-surface">
                    <div className="mx-auto flex max-w-6xl flex-col gap-6 px-4 py-12 sm:px-6 lg:flex-row lg:items-center lg:justify-between lg:gap-12">
                        <div className="max-w-2xl">
                            <h2 id="cta-heading" className="text-2xl font-semibold text-ink">{t('cta.heading')}</h2>
                            <p className="mt-2 text-base text-ink-muted">{t('cta.body')}</p>
                            <p className="mt-4 text-sm text-ink-soft">
                                {t.rich('cta.help', {
                                    faq: chunks => <Link href="/faq" className={linkClasses}>{chunks}</Link>,
                                    contact: chunks => <Link href="/contact" className={linkClasses}>{chunks}</Link>,
                                })}
                            </p>
                        </div>
                        <Link href="/register" className={cn(buttonClasses({ variant: 'primary' }), 'w-full shrink-0 sm:w-auto')}>
                            {t('cta.signUp')}
                        </Link>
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

/** One feature: title, a sentence, a short list, and its screen. Text first on phones; side by side from lg. */
function FeatureRow({
    title,
    body,
    points,
    caption,
    mock,
    mockFirst = false,
}: {
    title: string;
    body: string;
    points: string[];
    caption: string;
    mock: ReactNode;
    mockFirst?: boolean;
}) {
    // Top-aligned: the screens are much taller than the text, and centring left the
    // heading floating in space. pt-5 lines it up with the title inside the card.
    return (
        <div className="grid items-start gap-8 lg:grid-cols-2 lg:gap-12">
            <div className="max-w-xl lg:pt-5">
                <h3 className="text-lg font-semibold text-ink">{title}</h3>
                <p className="mt-2 text-base text-ink-muted">{body}</p>
                <ul className="mt-4 space-y-2">
                    {points.map(point => (
                        <li key={point} className="flex items-start gap-2 text-sm text-ink-muted">
                            <Check aria-hidden className="mt-0.5 size-4 shrink-0 text-ink-soft" />
                            <span>{point}</span>
                        </li>
                    ))}
                </ul>
            </div>
            <figure className={cn('min-w-0', mockFirst && 'lg:order-first')}>
                {mock}
                <figcaption className="mt-3 text-sm text-ink-soft">{caption}</figcaption>
            </figure>
        </div>
    );
}

/**
 * The inbox as an owner sees it: the conversation list beside the open chat
 * (the list drops away below md, as it does in the app on phones). Titles are
 * plain text, not headings, so example names stay out of the page outline.
 */
function DemoInbox({ t, formatters }: { t: HomeT; formatters: Formatters }) {
    const { formatDate, formatCurrency, formatNumber } = formatters;
    // Fixed clock times for the example, formatted per locale (09.12 / 09:12 AM).
    const time = (hour: number, minute: number) =>
        formatDate(Date.UTC(2026, 0, 1, hour, minute), { hour: '2-digit', minute: '2-digit', timeZone: 'UTC' });
    // Older chats show the weekday, as in the app's list (5 January 2026 is a Monday).
    const weekday = (day: number) => formatDate(Date.UTC(2026, 0, day), { weekday: 'long', timeZone: 'UTC' });

    // Unlike the app's list, the open row has no "handled by team" badge: in this
    // fixed-width pane it squeezed the name to "Budi S…" in English, and the chat
    // header beside it already shows the badge.
    const rows: { name: string; preview: string; meta: string; unread?: number; selected?: boolean }[] = [
        { name: DEMO_CONTACT, preview: t('demo.messages.reply'), meta: time(9, 21), selected: true },
        { name: 'Siti Rahmawati', preview: t('demo.previews.siti'), meta: time(9, 18), unread: 2 },
        { name: 'Dewi Lestari', preview: t('demo.previews.dewi'), meta: time(9, 2) },
        { name: 'Andi Pratama', preview: t('demo.previews.andi'), meta: time(8, 47) },
        { name: 'Agus Setiawan', preview: t('demo.previews.agus'), meta: t('demo.yesterday') },
        { name: 'Maya Putri', preview: t('demo.previews.maya'), meta: t('demo.yesterday') },
        { name: 'Rizky Hidayat', preview: t('demo.previews.rizky'), meta: weekday(5) },
        { name: 'Fitri Handayani', preview: t('demo.previews.fitri'), meta: weekday(5) },
    ];

    return (
        <div className="flex overflow-hidden rounded-card border bg-surface">
            {/* List pane: as tall as the thread beside it; rows past that are cut off, like a scrolled list. */}
            <div className="hidden w-80 shrink-0 flex-col overflow-hidden border-r md:flex">
                <div className="flex h-14 shrink-0 items-center border-b px-4">
                    <p className="truncate text-base font-semibold text-ink">{t('demo.inbox')}</p>
                </div>
                <ul className="divide-y border-b">
                    {rows.map(row => (
                        <li key={row.name}>
                            <ListRow
                                leading={<Avatar name={row.name} />}
                                title={row.name}
                                meta={row.meta}
                                description={
                                    <span className="flex items-center gap-2">
                                        <span className="min-w-0 flex-1 truncate">{row.preview}</span>
                                        {row.unread ? (
                                            <Badge tone="primary">
                                                <span aria-hidden>{formatNumber(row.unread)}</span>
                                                <span className="sr-only">{t('demo.unread', { count: formatNumber(row.unread) })}</span>
                                            </Badge>
                                        ) : null}
                                    </span>
                                }
                                emphasized={!!row.unread}
                                selected={row.selected}
                            />
                        </li>
                    ))}
                </ul>
            </div>

            <div className="flex min-w-0 flex-1 flex-col bg-surface-muted">
                {/* PanelHeader's look, without its heading element. */}
                <div className="flex h-14 shrink-0 items-center gap-3 border-b bg-surface px-4">
                    <Avatar name={DEMO_CONTACT} size={32} />
                    <div className="min-w-0 flex-1">
                        <p className="truncate text-base font-semibold text-ink">{DEMO_CONTACT}</p>
                        <p className="flex min-w-0 items-center gap-2 text-xs text-ink-soft">
                            <span className="truncate">{DEMO_CHANNEL}</span>
                            <Badge tone="warning">{t('demo.handledByTeam')}</Badge>
                        </p>
                    </div>
                </div>
                <div className="flex-1 px-4 py-4 sm:px-6">
                    <ChatDayDivider label={t('demo.today')} />
                    <ChatBubble className="mt-2" direction="in" time={time(9, 12)}>
                        {t('demo.messages.question')}
                    </ChatBubble>
                    <ChatBubble className="mt-4" direction="out" sender={{ kind: 'ai', agent: DEMO_AGENT }} time={time(9, 12)}>
                        {t('demo.messages.answer', { price: formatCurrency(385_000) })}
                    </ChatBubble>
                    <ChatBubble className="mt-4" direction="in" time={time(9, 15)}>
                        {t('demo.messages.orderStatus')}
                    </ChatBubble>
                    <p className="mt-4 text-center text-xs text-ink-soft">{t('demo.handoff')}</p>
                    <ChatBubble className="mt-4" direction="out" sender={{ kind: 'team', label: t('demo.team') }} time={time(9, 21)}>
                        {t('demo.messages.reply')}
                    </ChatBubble>
                </div>
                {/* The reply box, drawn rather than rendered: a real field here would take
                    focus and typing that goes nowhere. Hidden from assistive tech for the same reason. */}
                <div aria-hidden className="border-t bg-surface p-3">
                    <div className="flex h-9 items-center justify-between gap-2 rounded-control border border-strong px-3 text-sm text-ink-faint">
                        <span className="truncate">{t('demo.composer')}</span>
                        <SendHorizontal className="size-4 shrink-0" />
                    </div>
                </div>
            </div>
        </div>
    );
}

/** An agent's instructions and documents, as on the agents page. */
function AgentMock({ t, tc }: { t: HomeT; tc: CommonT }) {
    const docs = [
        { key: 'catalogue', type: 'pdf', Icon: FileText },
        { key: 'prices', type: 'word', Icon: FileText },
        { key: 'faq', type: 'web', Icon: Globe },
    ] as const;
    return (
        <Card className="overflow-hidden">
            <div className="flex items-start justify-between gap-4 px-5 pt-5">
                <div className="min-w-0">
                    <p className="text-lg font-semibold text-ink">{DEMO_AGENT}</p>
                    <p className="mt-1 text-sm text-ink-soft">{t('features.knowledge.mock.description')}</p>
                </div>
                <Badge tone="success">{tc('status.active')}</Badge>
            </div>
            <div className="p-5">
                <p className="text-sm font-medium text-ink">{t('features.knowledge.mock.instructionsLabel')}</p>
                <p className="mt-1.5 rounded-card bg-surface-muted p-4 text-sm text-ink">{t('features.knowledge.mock.instructions')}</p>
            </div>
            <div className="border-t px-5 pb-2 pt-4">
                <p className="text-sm font-medium text-ink">{t('features.knowledge.mock.documentsLabel')}</p>
                <p className="mt-1 text-sm text-ink-soft">{t('features.knowledge.mock.documentsHelp')}</p>
            </div>
            <ul className="divide-y">
                {docs.map(({ key, type, Icon }) => (
                    <li key={key}>
                        <ListRow
                            leading={<Icon aria-hidden className="size-4 shrink-0 text-ink-soft" />}
                            title={t(`features.knowledge.mock.docs.${key}`)}
                            description={t(`features.knowledge.mock.types.${type}`)}
                            trailing={<Badge tone="success">{t('features.knowledge.mock.ready')}</Badge>}
                        />
                    </li>
                ))}
            </ul>
        </Card>
    );
}

/** A connected number's settings, as on the channels page. Test mode is a badge here: a switch would invite a click. */
function ChannelMock({ t, tc }: { t: HomeT; tc: CommonT }) {
    return (
        <Card>
            <div className="px-5 pt-5">
                <p className="text-lg font-semibold text-ink">{DEMO_CHANNEL}</p>
                <div className="mt-1">
                    <StatusDot tone="success" label={tc('status.connected')} />
                </div>
            </div>
            <CardBody className="space-y-4">
                <dl className="grid gap-4 sm:grid-cols-2">
                    <div>
                        <dt className="text-sm font-medium text-ink">{t('features.testMode.mock.replies')}</dt>
                        <dd className="mt-1 inline-flex items-center gap-1.5 text-sm text-ink">
                            <Bot aria-hidden className="size-4 shrink-0 text-ink-soft" />
                            {DEMO_AGENT}
                        </dd>
                    </div>
                    <div>
                        <dt className="text-sm font-medium text-ink">{t('features.testMode.mock.fallbackLabel')}</dt>
                        <dd className="mt-1 text-sm tabular-nums text-ink">{DEMO_PHONE}</dd>
                    </div>
                </dl>
                <div className="border-t pt-4">
                    <div className="flex items-center justify-between gap-4">
                        <p className="text-sm font-medium text-ink">{t('features.testMode.mock.testMode')}</p>
                        <Badge tone="primary">{t('features.testMode.mock.on')}</Badge>
                    </div>
                    <p className="mt-1 text-sm text-ink-soft">{t('features.testMode.mock.testModeHint')}</p>
                    <ul className="mt-2 flex flex-wrap gap-2">
                        <li><Badge>{DEMO_PHONE}</Badge></li>
                    </ul>
                </div>
            </CardBody>
        </Card>
    );
}

/** The AI handling card with its most common handoff reasons, as on the dashboard. */
function DashboardMock({ t, formatNumber }: { t: HomeT; formatNumber: Formatters['formatNumber'] }) {
    const { handled, escalated, outsideKnowledge, couldNotAnswer } = DEMO_STATS;
    const total = handled + escalated;
    const share = (n: number) => `${(n / total) * 100}%`;
    const figures = [
        { key: 'handled', value: handled, dot: 'bg-brand' },
        { key: 'escalated', value: escalated, dot: 'bg-warning' },
        { key: 'total', value: total, dot: undefined },
    ] as const;
    const reasons = [
        { key: 'outsideKnowledge', count: outsideKnowledge },
        { key: 'couldNotAnswer', count: couldNotAnswer },
    ] as const;
    return (
        <Card>
            <div className="px-5 pt-5">
                <p className="text-lg font-semibold text-ink">{t('features.dashboard.mock.title')}</p>
                <p className="mt-1 text-sm text-ink-soft">{t('features.dashboard.mock.description')}</p>
            </div>
            <CardBody className="space-y-4">
                <div>
                    <p className="text-2xl font-semibold tabular-nums text-ink">{formatNumber(handled / total, { style: 'percent' })}</p>
                    <p className="mt-1 text-sm text-ink-soft">
                        {t('features.dashboard.mock.caption', { handled: formatNumber(handled), total: formatNumber(total) })}
                    </p>
                </div>
                {/* The split is stated in the figures below, so the bar itself is decorative. */}
                <div aria-hidden className="flex h-2 gap-0.5 overflow-hidden rounded-badge bg-surface-sunken">
                    <div className="bg-brand" style={{ width: share(handled) }} />
                    <div className="bg-warning" style={{ width: share(escalated) }} />
                </div>
                <dl className="grid grid-cols-1 gap-3 border-t pt-4 sm:grid-cols-3 sm:gap-4">
                    {figures.map(f => (
                        <div key={f.key} className="flex items-baseline justify-between gap-3 sm:block">
                            <dt className="flex items-center gap-1.5 text-sm text-ink-soft">
                                {f.dot && <span aria-hidden className={cn('inline-block size-2 shrink-0 rounded-full', f.dot)} />}
                                {t(`features.dashboard.mock.${f.key}`)}
                            </dt>
                            <dd className="text-lg font-semibold tabular-nums text-ink sm:mt-1">{formatNumber(f.value)}</dd>
                        </div>
                    ))}
                </dl>
                <div className="border-t pt-4">
                    <p className="text-sm font-semibold text-ink">{t('features.dashboard.mock.reasonsTitle')}</p>
                    <ul className="mt-1 divide-y">
                        {reasons.map(r => (
                            <li key={r.key} className="flex items-start justify-between gap-4 py-2.5 text-sm">
                                <span className="min-w-0 text-ink">{t(`features.dashboard.mock.reasons.${r.key}`)}</span>
                                <span className="shrink-0 font-medium tabular-nums text-ink">{formatNumber(r.count)}</span>
                            </li>
                        ))}
                    </ul>
                </div>
            </CardBody>
        </Card>
    );
}

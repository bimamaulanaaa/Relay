'use client';

import {
    createContext,
    useCallback,
    useContext,
    useEffect,
    useMemo,
    useRef,
    useState,
    useTransition,
    type ReactNode,
} from 'react';
import { useRouter } from 'next/navigation';
import { isLocale, localeCookieString, localeFromCookies, type Locale } from './config';
import { createFormatters, createTranslator, type Catalog } from './core';
import { setActiveCatalog } from './translate';
import type { ClientMessages, ClientNamespace, Formatters, Translator } from './types';

// Client-side entry point. The root layout resolves the locale on the server
// and hands I18nProvider that locale's messages (client namespaces only), so
// the server render and hydration read the same strings and the page never
// flashes the other language. The browser never holds the other locale.

export interface I18nContextValue extends Formatters {
    /** The language the UI is rendered in. */
    locale: Locale;
    /**
     * The language the user just picked while its strings are still on their
     * way from the server, otherwise null. A language picker shows this as the
     * selected option so the click registers at once.
     */
    pendingLocale: Locale | null;
    setLocale: (next: Locale) => void;
}

interface ContextValue extends I18nContextValue {
    catalog: Catalog;
}

const I18nContext = createContext<ContextValue | null>(null);

export function I18nProvider({
    locale,
    messages,
    children,
}: {
    locale: Locale;
    messages: ClientMessages;
    children: ReactNode;
}) {
    const router = useRouter();
    const [isPending, startTransition] = useTransition();
    const [requested, setRequested] = useState<Locale | null>(null);
    const retried = useRef(false);

    // Adopt new messages when the locale changes. Every router.refresh() hands
    // over a freshly deserialised but identical `messages` object, and
    // following its identity would give every `t` a new identity and re-run
    // the effects that list it. In development, dictionary edits arrive the
    // same way (server HMR re-renders the layout), so there the content is
    // compared too. Done during render, not in an effect, so no frame mixes
    // the old strings with the new <html lang> or formatters.
    const [catalog, setCatalog] = useState<Catalog>(() => ({ locale, messages }));
    let current = catalog;
    if (
        catalog.locale !== locale ||
        (process.env.NODE_ENV !== 'production' &&
            catalog.messages !== messages &&
            JSON.stringify(catalog.messages) !== JSON.stringify(messages))
    ) {
        current = { locale, messages };
        setCatalog(current);
    }

    // translate() reads the same catalog. Published during render so children
    // that call it while rendering (agentTemplates' getters) already get this
    // pass's language. Browser only: on the server this module is shared by
    // concurrent requests in different languages.
    if (typeof window !== 'undefined') setActiveCatalog(current);

    const setLocale = useCallback(
        (next: Locale) => {
            if (!isLocale(next)) return;
            document.cookie = localeCookieString(next);
            setRequested(next);
            retried.current = false;
            // The new language's strings live on the server. The refresh
            // re-renders the root layout, which sends them as `messages`, and
            // strings, formatters and <html lang> switch together in one
            // commit. Until it lands the page stays entirely in the old
            // language (never raw keys); pendingLocale covers the picker.
            startTransition(() => router.refresh());
        },
        [router],
    );

    // Once nothing is in flight, settle a switch that did not arrive. A
    // navigation started during the refresh discards it (Next lets navigations
    // win) and never re-renders the root layout, so if the cookie holds the
    // choice, refresh once more. If the cookie did not stick (cookies blocked),
    // the server cannot know the choice, so stay in the language we have.
    useEffect(() => {
        if (isPending || requested === null) return;
        if (requested !== locale && !retried.current && localeFromCookies(document.cookie) === requested) {
            retried.current = true;
            startTransition(() => router.refresh());
            return;
        }
        setRequested(null);
    }, [isPending, requested, locale, router]);

    const pendingLocale = isPending && requested !== null && requested !== current.locale ? requested : null;

    // Separate from the context value so formatter identities, like `t`, only
    // change with the language and not with pendingLocale.
    const formatters = useMemo(() => createFormatters(current.locale), [current.locale]);

    const value = useMemo<ContextValue>(
        () => ({ locale: current.locale, pendingLocale, setLocale, catalog: current, ...formatters }),
        [current, pendingLocale, setLocale, formatters],
    );

    return <I18nContext.Provider value={value}>{children}</I18nContext.Provider>;
}

function useContextValue(): ContextValue {
    const ctx = useContext(I18nContext);
    if (!ctx) throw new Error('useI18n/useT must be used inside <I18nProvider> (mounted by the root layout).');
    return ctx;
}

export function useI18n(): I18nContextValue {
    return useContextValue();
}

// Stable for a given locale, so `t` is safe in effect and callback deps. Only
// the namespaces the browser receives are accepted (see CLIENT_NAMESPACES);
// server-only ones such as 'legal' and 'home' do not compile here.
export function useT<N extends ClientNamespace>(ns: N): Translator<N> {
    const { catalog } = useContextValue();
    return useMemo(() => createTranslator(catalog, ns), [catalog, ns]);
}

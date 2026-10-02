import { cookies, headers } from 'next/headers';
import { DEFAULT_LOCALE, LOCALE_COOKIE, isLocale, localeFromAcceptLanguage, type Locale } from './config';
import { createFormatters, createTranslator, type Catalog } from './core';
import { CLIENT_NAMESPACES, dictionaries } from './dictionaries';
import type { ClientMessages, Formatters, Namespace, Translator } from './types';

// Server-side entry point: server components, layouts and generateMetadata.
// Importing next/headers here keeps this module out of client bundles; client
// components use '@/lib/i18n/client' instead.
//
// In Next 15 cookies() and headers() return promises, so every helper that
// resolves the locale is async and must be awaited by its callers.

// The server reads the full dictionaries directly. id is typed against en, so
// a missing id key does not compile; the en fallback is a safety net for keys
// that reach t() past the type checker.
const enCatalog: Catalog = { locale: 'en', messages: dictionaries.en };
const catalogs: Record<Locale, Catalog> = {
    en: enCatalog,
    id: { locale: 'id', messages: dictionaries.id, fallback: enCatalog },
};

// Built once per locale rather than per request. React serialises the object
// into the page's RSC payload, so it must stay plain data (strings and nested
// objects only), which the dictionaries already are.
function pickClientMessages(locale: Locale): ClientMessages {
    const all = dictionaries[locale];
    return Object.fromEntries(CLIENT_NAMESPACES.map(ns => [ns, all[ns]])) as ClientMessages;
}

const clientMessages: Record<Locale, ClientMessages> = {
    en: pickClientMessages('en'),
    id: pickClientMessages('id'),
};

// Order: an explicit choice (cookie) beats what the browser advertises, and a
// visitor we know nothing about gets Indonesian.
export async function getLocale(): Promise<Locale> {
    const fromCookie = (await cookies()).get(LOCALE_COOKIE)?.value;
    if (isLocale(fromCookie)) return fromCookie;
    const acceptLanguage = (await headers()).get('accept-language');
    return acceptLanguage ? localeFromAcceptLanguage(acceptLanguage) : DEFAULT_LOCALE;
}

export async function getT<N extends Namespace>(ns: N): Promise<Translator<N>> {
    return createTranslator(catalogs[await getLocale()], ns);
}

export async function getFormatters(): Promise<Formatters> {
    return createFormatters(await getLocale());
}

// The messages the browser gets for `locale`: its client namespaces only, and
// no other locale. The root layout passes them to I18nProvider.
export function getClientMessages(locale: Locale): ClientMessages {
    return clientMessages[locale];
}

import { DEFAULT_LOCALE, isLocale, localeFromCookies, type Locale } from './config';
import { resolveMessage, warnMissing, type Catalog } from './core';
import type { ClientKey, ClientNamespace, Vars } from './types';

// For code that runs outside React (axios interceptors, helpers that fire
// toasts) and so cannot call useT(). Browser-only: the messages it reads are
// the ones I18nProvider received from the server, and the provider only
// publishes them in the browser, so server code must use getT() from
// '@/lib/i18n/server' instead.

// The catalog I18nProvider is rendering with. Module state is shared by every
// request on the server, which is why the provider only sets it in the browser.
let activeCatalog: Catalog | null = null;

/** @internal Called by I18nProvider; not for application code. */
export function setActiveCatalog(catalog: Catalog): void {
    activeCatalog = catalog;
}

// The language the UI is showing right now. That is the provider's catalog
// once it has rendered, which can trail the cookie for the moment a language
// switch is in flight, so callers stay consistent with translate(). Before the
// provider has rendered: the cookie (the user's explicit choice), then <html
// lang> (what the server resolved from Accept-Language), then Indonesian.
export function getClientLocale(): Locale {
    if (activeCatalog) return activeCatalog.locale;
    if (typeof document === 'undefined') return DEFAULT_LOCALE;
    const fromCookie = localeFromCookies(document.cookie);
    if (fromCookie) return fromCookie;
    const fromHtml = document.documentElement.lang;
    return isLocale(fromHtml) ? fromHtml : DEFAULT_LOCALE;
}

// translate('common.planGate.generic') — the first segment is the namespace,
// which must be one the browser receives (ClientKey enforces that). Called
// before the provider has rendered (e.g. at module load) or on the server,
// there are no messages to read, so it returns the key, as for any missing key.
export function translate(key: ClientKey, vars?: Vars): string {
    if (!activeCatalog) {
        warnMissing(
            `translate("${key}") ran with no messages loaded (on the server, or before I18nProvider rendered). ` +
                'Call it at the moment the text is needed, in the browser; use getT on the server.',
        );
        return key;
    }
    const dot = key.indexOf('.');
    const ns = key.slice(0, dot) as ClientNamespace;
    return resolveMessage(activeCatalog, ns, key.slice(dot + 1), vars);
}

// Locale constants shared by server and client code. Deliberately free of
// React and next/* imports so any bundle (server components, client
// components, plain modules like lib/api.ts) can import it.

export const LOCALES = ['id', 'en'] as const;
export type Locale = (typeof LOCALES)[number];

// Indonesian first: the product is built for Indonesian small businesses, so a
// visitor we know nothing about gets Indonesian.
export const DEFAULT_LOCALE: Locale = 'id';

export const LOCALE_COOKIE = 'relay_lang';
export const LOCALE_COOKIE_MAX_AGE = 60 * 60 * 24 * 365;

// BCP 47 tags handed to Intl. Kept separate from Locale so the cookie and
// <html lang> stay short while Intl still gets a region for date/number style.
export const INTL_LOCALE: Record<Locale, string> = {
    id: 'id-ID',
    en: 'en-US',
};

// Each language is named in itself so a user who landed on the wrong one can
// still recognise their own; these are never translated.
export const LOCALE_LABELS: Record<Locale, string> = {
    id: 'Bahasa Indonesia',
    en: 'English',
};

export const LOCALE_SHORT_LABELS: Record<Locale, string> = {
    id: 'ID',
    en: 'EN',
};

export function isLocale(value: unknown): value is Locale {
    return typeof value === 'string' && (LOCALES as readonly string[]).includes(value);
}

// Picks the most preferred of id/en from an Accept-Language header, honouring
// q-values; anything else (or no header) falls back to Indonesian rather than
// to English, because an unlisted language says nothing about English skills.
export function localeFromAcceptLanguage(header: string | null | undefined): Locale {
    if (!header) return DEFAULT_LOCALE;
    const ranked = header
        .split(',')
        .map((part, index) => {
            const [tag, ...params] = part.trim().split(';');
            const qParam = params.map(p => p.trim()).find(p => p.startsWith('q='));
            const q = qParam ? Number(qParam.slice(2)) : 1;
            return {
                lang: tag.trim().toLowerCase().split('-')[0],
                q: Number.isFinite(q) ? q : 0,
                index,
            };
        })
        .filter(entry => entry.q > 0)
        .sort((a, b) => b.q - a.q || a.index - b.index);

    for (const { lang } of ranked) {
        // "in" is the pre-1989 ISO code some older Android/Java stacks still send.
        if (lang === 'id' || lang === 'in') return 'id';
        if (lang === 'en') return 'en';
    }
    return DEFAULT_LOCALE;
}

export function localeCookieString(locale: Locale): string {
    return `${LOCALE_COOKIE}=${locale}; path=/; max-age=${LOCALE_COOKIE_MAX_AGE}; samesite=lax`;
}

// Reads the locale cookie out of a `document.cookie` string; undefined when it
// is absent or holds something other than a supported locale.
export function localeFromCookies(cookies: string): Locale | undefined {
    const match = cookies.match(new RegExp(`(?:^|;\\s*)${LOCALE_COOKIE}=([^;]*)`));
    const value = match ? decodeURIComponent(match[1]) : undefined;
    return isLocale(value) ? value : undefined;
}

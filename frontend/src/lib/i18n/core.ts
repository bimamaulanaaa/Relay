import { Fragment, createElement, type ReactNode } from 'react';
import { DEFAULT_LOCALE, INTL_LOCALE, type Locale } from './config';
import type {
    DateInput,
    Formatters,
    LocaleDictionary,
    Namespace,
    PluralForms,
    RichValues,
    Translator,
    Vars,
} from './types';

// Runtime shared by the client hooks, the server helpers and translate(). It
// holds no locale state and imports no dictionaries: callers pass in the
// messages to read from, so this module can ship to the browser without
// dragging every dictionary along.

// The messages one translator reads. The server builds these from the full
// dictionaries (every namespace, with en behind id); the browser has only the
// client namespaces of the active locale that the root layout sent it.
export interface Catalog {
    locale: Locale;
    messages: Partial<LocaleDictionary>;
    // Consulted for a key `messages` lacks. Only the server has one (en behind
    // id): the browser holds a single locale, so it has nothing to fall back to.
    fallback?: Catalog;
}

type Entry = string | PluralForms;

const warned = new Set<string>();

// Development-only, once per message: a gap shows on screen as the raw key, and
// the console says why.
export function warnMissing(message: string) {
    if (process.env.NODE_ENV === 'production' || warned.has(message)) return;
    warned.add(message);
    console.warn(`[i18n] ${message}`);
}

function isPluralForms(value: unknown): value is PluralForms {
    if (!value || typeof value !== 'object') return false;
    const keys = Object.keys(value);
    return (
        typeof (value as PluralForms).other === 'string' &&
        keys.every(k => k === 'zero' || k === 'one' || k === 'other')
    );
}

function lookup(messages: Catalog['messages'], ns: Namespace, key: string): Entry | undefined {
    let node: unknown = messages[ns];
    for (const part of key.split('.')) {
        if (!node || typeof node !== 'object') return undefined;
        node = (node as Record<string, unknown>)[part];
    }
    if (typeof node === 'string' || isPluralForms(node)) return node;
    return undefined;
}

const pluralRulesCache = new Map<Locale, Intl.PluralRules>();

function pluralCategory(locale: Locale, count: number): Intl.LDMLPluralRule {
    let rules = pluralRulesCache.get(locale);
    if (!rules) {
        rules = new Intl.PluralRules(INTL_LOCALE[locale]);
        pluralRulesCache.set(locale, rules);
    }
    return rules.select(count);
}

// The plural form is chosen with the rules of the locale the entry came from,
// so an en entry used as a fallback on an id page still reads "1 message".
function selectForm(entry: Entry, source: Locale, vars?: Vars | RichValues): string {
    if (typeof entry === 'string') return entry;
    const raw = vars?.count;
    const count = typeof raw === 'number' ? raw : Number(raw);
    if (!Number.isFinite(count)) return entry.other;
    if (count === 0 && entry.zero !== undefined) return entry.zero;
    return pluralCategory(source, count) === 'one' ? entry.one : entry.other;
}

// Unknown placeholders are left as written so a missing variable is visible
// rather than silently blank.
function interpolate(text: string, vars?: Vars | RichValues): string {
    if (!vars) return text;
    return text.replace(/\{(\w+)\}/g, (match, name: string) => {
        if (!Object.prototype.hasOwnProperty.call(vars, name)) return match;
        const value = vars[name];
        return typeof value === 'string' || typeof value === 'number' ? String(value) : match;
    });
}

// Resolves the raw message for a key: the catalog's own locale, then its
// fallback (server only), then the fully-qualified key itself so a gap is
// obvious on screen. The types make a missing key a compile error, so the last
// step only shows up for keys built at runtime past the type checker (a cast,
// a backend value used as a key) or a namespace the browser was never sent.
function resolveTemplate(
    catalog: Catalog,
    ns: Namespace,
    key: string,
    vars?: Vars | RichValues,
): string {
    if (typeof key !== 'string' || key === '') return '';
    const own = lookup(catalog.messages, ns, key);
    if (own !== undefined) return selectForm(own, catalog.locale, vars);
    const { fallback } = catalog;
    if (fallback) {
        const entry = lookup(fallback.messages, ns, key);
        if (entry !== undefined) {
            warnMissing(`"${ns}.${key}" is missing in ${catalog.locale}; using ${fallback.locale}.`);
            return selectForm(entry, fallback.locale, vars);
        }
    }
    warnMissing(
        catalog.messages[ns] === undefined
            ? `namespace "${ns}" is not loaded here, so "${ns}.${key}" cannot be shown. ` +
                  'In the browser only CLIENT_NAMESPACES (dictionaries/index.ts) exist; use getT in a server component for the others.'
            : `"${ns}.${key}" is missing in ${catalog.locale}.`,
    );
    return `${ns}.${key}`;
}

export function resolveMessage(catalog: Catalog, ns: Namespace, key: string, vars?: Vars): string {
    return interpolate(resolveTemplate(catalog, ns, key, vars), vars);
}

// --- Rich text -------------------------------------------------------------
//
// Messages may wrap spans in simple tags, e.g. "Read our <link>terms</link>".
// Tags are parsed from the dictionary template *before* variables are filled
// in, so user-supplied values can never introduce markup.

type RichNode = string | { tag: string; children: RichNode[] };

function parseTags(template: string): RichNode[] {
    const root: { tag: string; children: RichNode[] } = { tag: '', children: [] };
    const stack = [root];
    const re = /<(\/?)([a-zA-Z][\w-]*)>/g;
    let last = 0;
    let match: RegExpExecArray | null;
    while ((match = re.exec(template))) {
        const top = stack[stack.length - 1];
        if (match.index > last) top.children.push(template.slice(last, match.index));
        const [raw, closing, name] = match;
        if (!closing) {
            const el = { tag: name, children: [] as RichNode[] };
            top.children.push(el);
            stack.push(el);
        } else if (stack.length > 1 && top.tag === name) {
            stack.pop();
        } else {
            top.children.push(raw);
        }
        last = re.lastIndex;
    }
    if (last < template.length) stack[stack.length - 1].children.push(template.slice(last));
    return root.children;
}

function renderRich(nodes: RichNode[], values?: RichValues): ReactNode {
    const parts = nodes.map(node => {
        if (typeof node === 'string') return interpolate(node, values);
        const inner = renderRich(node.children, values);
        const render = values?.[node.tag];
        return typeof render === 'function' ? render(inner) : inner;
    });
    // Spread as children so React does not ask for keys on the array.
    return createElement(Fragment, null, ...parts);
}

export function resolveRich(
    catalog: Catalog,
    ns: Namespace,
    key: string,
    values?: RichValues,
): ReactNode {
    return renderRich(parseTags(resolveTemplate(catalog, ns, key, values)), values);
}

export function createTranslator<N extends Namespace>(catalog: Catalog, ns: N): Translator<N> {
    const t = (key: string, vars?: Vars) => resolveMessage(catalog, ns, key, vars);
    const rich = (key: string, values?: RichValues) => resolveRich(catalog, ns, key, values);
    return Object.assign(t, { rich }) as Translator<N>;
}

// --- Formatting ------------------------------------------------------------

function toDate(value: DateInput): Date {
    return value instanceof Date ? value : new Date(value);
}

const dateFormatCache = new Map<string, Intl.DateTimeFormat>();
const numberFormatCache = new Map<string, Intl.NumberFormat>();

function dateFormat(tag: string, options: Intl.DateTimeFormatOptions) {
    const cacheKey = tag + JSON.stringify(options);
    let fmt = dateFormatCache.get(cacheKey);
    if (!fmt) {
        fmt = new Intl.DateTimeFormat(tag, options);
        dateFormatCache.set(cacheKey, fmt);
    }
    return fmt;
}

function numberFormat(tag: string, options: Intl.NumberFormatOptions) {
    const cacheKey = tag + JSON.stringify(options);
    let fmt = numberFormatCache.get(cacheKey);
    if (!fmt) {
        fmt = new Intl.NumberFormat(tag, options);
        numberFormatCache.set(cacheKey, fmt);
    }
    return fmt;
}

const DEFAULT_DATE_OPTIONS: Intl.DateTimeFormatOptions = {
    day: 'numeric',
    month: 'long',
    year: 'numeric',
};

const RELATIVE_UNITS: [Intl.RelativeTimeFormatUnit, number][] = [
    ['year', 60 * 60 * 24 * 365],
    ['month', 60 * 60 * 24 * 30],
    ['week', 60 * 60 * 24 * 7],
    ['day', 60 * 60 * 24],
    ['hour', 60 * 60],
    ['minute', 60],
    ['second', 1],
];

export function createFormatters(locale: Locale = DEFAULT_LOCALE): Formatters {
    const tag = INTL_LOCALE[locale];
    return {
        formatDate(value, options = DEFAULT_DATE_OPTIONS) {
            const date = toDate(value);
            if (Number.isNaN(date.getTime())) return '';
            return dateFormat(tag, options).format(date);
        },
        formatNumber(value, options = {}) {
            return numberFormat(tag, options).format(value);
        },
        // Prices are always rupiah in Indonesian style ("Rp 19.000"), whatever
        // the UI language, because that is how the business is billed.
        formatCurrency(amount) {
            return numberFormat('id-ID', {
                style: 'currency',
                currency: 'IDR',
                minimumFractionDigits: 0,
                maximumFractionDigits: 0,
            }).format(amount);
        },
        formatRelativeTime(value, options = {}) {
            const date = toDate(value);
            if (Number.isNaN(date.getTime())) return '';
            const now = options.now === undefined ? Date.now() : toDate(options.now).getTime();
            const diffSeconds = (date.getTime() - now) / 1000;
            const rtf = new Intl.RelativeTimeFormat(tag, {
                numeric: 'auto',
                style: options.style ?? 'long',
            });
            for (const [unit, seconds] of RELATIVE_UNITS) {
                if (Math.abs(diffSeconds) >= seconds || unit === 'second') {
                    return rtf.format(Math.trunc(diffSeconds / seconds), unit);
                }
            }
            return '';
        },
    };
}

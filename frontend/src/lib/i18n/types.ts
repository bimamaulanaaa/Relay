import type { ReactNode } from 'react';
import type { CLIENT_NAMESPACES, Dictionary } from './dictionaries';

// An English plural entry. Indonesian has no grammatical plural, so the id
// dictionary may give a plain string for the same key (see Messages below).
// `zero` is optional and wins over `one`/`other` when count === 0.
export type PluralForms = {
    zero?: string;
    one: string;
    other: string;
};

// Shape every en dictionary must satisfy (`export const x = {...} satisfies MessageTree`).
export interface MessageTree {
    [key: string]: string | PluralForms | MessageTree;
}

// A plural entry is an object whose keys are only zero/one/other. A nested group
// that happens to contain `one` next to other keys stays a group.
type IsPlural<V> = V extends PluralForms
    ? [Exclude<keyof V, keyof PluralForms>] extends [never]
        ? true
        : false
    : false;

// The type an id dictionary must have, derived from its en counterpart: the same
// keys (a missing or extra key is a compile error), every string widened to
// `string`, and plural entries allowed to collapse to a single string. An empty
// en object maps to Record<string, never> because a plain `{}` type would let
// an id stub grow keys that en does not have.
export type Messages<T> = [keyof T] extends [never]
    ? Record<string, never>
    : {
          [K in keyof T]: T[K] extends string
              ? string
              : IsPlural<T[K]> extends true
                  ? string | PluralForms
                  : Messages<T[K]>;
      };

// Every dotted path to a translatable leaf, e.g. 'form.title' | 'form.save'.
export type KeyPath<T> = T extends object
    ? {
          [K in keyof T & string]: T[K] extends string
              ? K
              : IsPlural<T[K]> extends true
                  ? K
                  : `${K}.${KeyPath<T[K]>}`;
      }[keyof T & string]
    : never;

export type Namespace = keyof Dictionary;

// The namespaces the browser receives (see CLIENT_NAMESPACES). useT and
// translate() accept only these; server code (getT) may use any Namespace.
export type ClientNamespace = (typeof CLIENT_NAMESPACES)[number];

// One locale's full set of messages: en itself, or an id dictionary typed against it.
export type LocaleDictionary = { [N in Namespace]: Messages<Dictionary[N]> };

// What the root layout hands to I18nProvider: the active locale's client
// namespaces, as a plain object so it can cross the server/client boundary.
export type ClientMessages = Pick<LocaleDictionary, ClientNamespace>;

// A valid key inside one namespace: TKey<'agents'> is 'form.title' | ...
export type TKey<N extends Namespace> = KeyPath<Dictionary[N]>;

// A valid fully-qualified key in any namespace: 'legal.privacy.title' | ...
export type AnyKey = { [N in Namespace]: `${N}.${TKey<N>}` }[Namespace];

// A fully-qualified key in a client namespace, used by translate(): 'common.actions.save' | ...
export type ClientKey = { [N in ClientNamespace]: `${N}.${TKey<N>}` }[ClientNamespace];

// Values substituted into {name} placeholders. `count` also selects the plural form.
export type Vars = Record<string, string | number>;

// Values for t.rich(): functions render <tag>…</tag> spans, strings/numbers fill {name}.
export type RichValues = Record<string, string | number | ((chunks: ReactNode) => ReactNode)>;

export interface Translator<N extends Namespace> {
    (key: TKey<N>, vars?: Vars): string;
    rich(key: TKey<N>, values?: RichValues): ReactNode;
}

export type DateInput = Date | string | number;

export interface Formatters {
    formatDate(value: DateInput, options?: Intl.DateTimeFormatOptions): string;
    formatNumber(value: number, options?: Intl.NumberFormatOptions): string;
    formatCurrency(amount: number): string;
    formatRelativeTime(
        value: DateInput,
        options?: { style?: Intl.RelativeTimeFormatStyle; now?: DateInput },
    ): string;
}

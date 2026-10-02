// Every dictionary, for both locales, lives only on the server. The browser is
// sent just the active locale's client namespaces, by the root layout (see
// getClientMessages in ../server.ts). This import turns any client-side import
// of this module into a build error, so the whole set (legal prose included)
// cannot slip back into the client bundles.
import 'server-only';

import type { Locale } from '../config';
import type { LocaleDictionary } from '../types';

import { common as enCommon } from './en/common';
import { nav as enNav } from './en/nav';
import { home as enHome } from './en/home';
import { auth as enAuth } from './en/auth';
import { legal as enLegal } from './en/legal';
import { inbox as enInbox } from './en/inbox';
import { agents as enAgents } from './en/agents';
import { onboarding as enOnboarding } from './en/onboarding';
import { channels as enChannels } from './en/channels';
import { settings as enSettings } from './en/settings';
import { billing as enBilling } from './en/billing';
import { dashboard as enDashboard } from './en/dashboard';

import { common as idCommon } from './id/common';
import { nav as idNav } from './id/nav';
import { home as idHome } from './id/home';
import { auth as idAuth } from './id/auth';
import { legal as idLegal } from './id/legal';
import { inbox as idInbox } from './id/inbox';
import { agents as idAgents } from './id/agents';
import { onboarding as idOnboarding } from './id/onboarding';
import { channels as idChannels } from './id/channels';
import { settings as idSettings } from './id/settings';
import { billing as idBilling } from './id/billing';
import { dashboard as idDashboard } from './id/dashboard';

const en = {
    common: enCommon,
    nav: enNav,
    home: enHome,
    auth: enAuth,
    legal: enLegal,
    inbox: enInbox,
    agents: enAgents,
    onboarding: enOnboarding,
    channels: enChannels,
    settings: enSettings,
    billing: enBilling,
    dashboard: enDashboard,
};

export type Dictionary = typeof en;

// Namespaces read by client components (useT, translate). Only these are sent
// to the browser. The rest (home, legal) are rendered by server components
// alone, so their copy never leaves the server. useT and translate only accept
// the namespaces listed here: a client component that asks for another one
// fails to compile instead of rendering raw keys.
export const CLIENT_NAMESPACES = [
    'common',
    'nav',
    'auth',
    'inbox',
    'agents',
    'onboarding',
    'channels',
    'settings',
    'billing',
    'dashboard',
] as const satisfies readonly (keyof Dictionary)[];

const id: LocaleDictionary = {
    common: idCommon,
    nav: idNav,
    home: idHome,
    auth: idAuth,
    legal: idLegal,
    inbox: idInbox,
    agents: idAgents,
    onboarding: idOnboarding,
    channels: idChannels,
    settings: idSettings,
    billing: idBilling,
    dashboard: idDashboard,
};

export const dictionaries: Record<Locale, LocaleDictionary> = { en, id };

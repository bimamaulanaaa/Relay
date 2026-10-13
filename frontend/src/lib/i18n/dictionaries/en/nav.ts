import type { MessageTree } from '@/lib/i18n/types';

// App sidebar. Page titles reuse these labels (PageHeader title={tn('…')}),
// so the menu and the page always use the same words.
export const nav = {
    label: 'Main menu',
    inbox: 'Inbox',
    channels: 'Channels',
    agents: 'AI agents',
    dashboard: 'Dashboard',
    billing: 'Billing',
    settings: 'Settings',
    signedInAs: 'Signed in as',
    logout: 'Log out',
} satisfies MessageTree;

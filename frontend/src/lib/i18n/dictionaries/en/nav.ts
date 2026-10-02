import type { MessageTree } from '@/lib/i18n/types';

// App sidebar. Owned by the i18n foundation pass.
export const nav = {
    inbox: 'Inbox',
    channels: 'Channels',
    agents: 'AI Agents',
    dashboard: 'Dashboard',
    billing: 'Billing',
    settings: 'Settings',
    logout: 'Logout',
} satisfies MessageTree;

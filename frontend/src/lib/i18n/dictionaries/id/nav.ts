import type { Messages } from '@/lib/i18n/types';
import type { nav as en } from '../en/nav';

export const nav: Messages<typeof en> = {
    label: 'Menu utama',
    inbox: 'Kotak Masuk',
    channels: 'Channel',
    agents: 'Agen AI',
    dashboard: 'Dasbor',
    billing: 'Langganan',
    settings: 'Pengaturan',
    signedInAs: 'Masuk sebagai',
    logout: 'Keluar',
};

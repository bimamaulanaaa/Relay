import type { Messages } from '@/lib/i18n/types';
import type { dashboard as en } from '../en/dashboard';

// Dashboard (src/app/dashboard).
// Typed against ../en/dashboard.ts, so a missing or extra key is a compile error.
export const dashboard: Messages<typeof en> = {
    header: {
        subtitle: 'Kinerja AI Anda — pengalihan ke tim, waktu balasan, dan aksi AI.',
    },
    period: {
        last24h: '24 jam',
        last7d: '7 hari',
        last30d: '30 hari',
        last90d: '90 hari',
        lastDays: '{days} hari',
    },
    status: {
        loadError: 'Dasbor gagal dimuat. Muat ulang halaman atau coba lagi nanti.',
    },
    aiHandling: {
        title: 'Tingkat penanganan AI',
        handled: 'Ditangani AI',
        escalated: 'Dialihkan ke tim',
        total: 'Total percakapan',
        empty: 'Belum ada percakapan pada periode ini.',
    },
    escalations: {
        title: 'Pengalihan ke tim',
        trendTooltip: '{date}: {shown} pengalihan',
        empty: 'Belum ada percakapan yang dialihkan ke tim.',
        reasons: {
            aiUnavailable: 'Layanan AI sempat tidak tersedia',
            routerUnavailable: 'Layanan AI sempat tidak tersedia saat memilih agen',
            outsideKnowledge: 'Pertanyaan di luar pengetahuan bisnis',
            agentCouldNotAnswer: 'Agen tidak bisa menjawab',
            noReason: 'Alasan tidak disebutkan',
        },
    },
    open: {
        title: 'Percakapan terbuka',
        unreadTotal: '({count} belum dibaca)',
        unread: '{count} belum dibaca',
        empty: 'Semua beres — tidak ada percakapan terbuka.',
        deletedChannel: 'Channel terhapus',
    },
    responseTime: {
        title: 'Waktu balasan AI',
        median: 'Umumnya',
        p90: '90% dalam',
        sample: 'Balasan',
        empty: 'Belum ada balasan AI. Waktu balasan muncul setelah balasan pertama.',
    },
    duration: {
        milliseconds: '{value} ms',
        seconds: '{value} dtk',
        minutes: '{value} mnt',
        hours: '{value} jam',
    },
    devices: {
        title: 'Perangkat WhatsApp',
        empty: 'Belum ada channel.',
        lastSeen: 'aktif {time}',
        noActivity: 'belum ada aktivitas',
    },
    tools: {
        title: 'Aksi AI',
        emptyTitle: 'Belum ada aksi yang dijalankan AI.',
        emptyHint: 'Aksi seperti mengirim gambar atau bertanya ke agen lain akan muncul di sini setelah AI menjalankannya.',
        succeeded: '{count} berhasil',
        failed: '{count} gagal',
        names: {
            sendImage: 'Kirim gambar',
            askOtherAgent: 'Tanya agen lain',
            escalateToHuman: 'Alihkan ke tim',
        },
    },
};

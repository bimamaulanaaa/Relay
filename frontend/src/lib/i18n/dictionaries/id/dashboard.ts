import type { Messages } from '@/lib/i18n/types';
import type { dashboard as en } from '../en/dashboard';

// Dashboard (src/app/dashboard).
// Typed against ../en/dashboard.ts, so a missing or extra key is a compile error.
export const dashboard: Messages<typeof en> = {
    header: {
        subtitle: 'Kinerja AI Anda: percakapan yang diselesaikan, pengalihan ke tim, waktu balas, dan aksi AI.',
    },
    period: {
        label: 'Periode',
        last24h: '24 jam',
        last7d: '7 hari',
        last30d: '30 hari',
        last90d: '90 hari',
        inLast: '{days} hari terakhir',
    },
    status: {
        loadError: 'Dasbor gagal dimuat. Muat ulang halaman atau coba lagi beberapa menit lagi.',
    },
    aiHandling: {
        title: 'Tingkat penanganan AI',
        description: 'Percakapan yang berisi pesan pelanggan, {period}.',
        caption: '{handled} dari {total} percakapan diselesaikan AI tanpa dialihkan ke tim',
        handled: 'Diselesaikan AI',
        escalated: 'Dialihkan ke tim',
        total: 'Total percakapan',
        empty: 'Belum ada pesan pelanggan pada periode ini.',
    },
    escalations: {
        title: 'Pengalihan ke tim',
        description: 'Berapa kali AI menyerahkan percakapan ke tim Anda, {period}.',
        countLabel: 'pengalihan',
        trendLabel: 'Pengalihan per hari',
        trendTooltip: '{date}: {shown} pengalihan',
        trendPeak: 'Hari tersibuk: {date}, {shown} pengalihan',
        reasonsTitle: 'Alasan paling sering',
        empty: 'AI belum mengalihkan percakapan ke tim pada periode ini.',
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
        description: 'Belum ditandai selesai, di semua channel, saat ini.',
        unread: '{count} belum dibaca',
        byChannel: 'Per channel',
        openColumn: 'Terbuka',
        empty: 'Tidak ada percakapan terbuka saat ini.',
        deletedChannel: 'Channel terhapus',
    },
    responseTime: {
        title: 'Waktu balas AI',
        description: 'Dari pesan pelanggan sampai balasan pertama AI, {period}.',
        median: 'Waktu balas median',
        p90: '90% balasan dalam',
        sample: 'Balasan diukur',
        empty: 'Belum ada balasan AI pada periode ini. Waktu balas muncul setelah balasan pertama.',
    },
    duration: {
        milliseconds: '{value} ms',
        seconds: '{value} dtk',
        minutes: '{value} mnt',
        hours: '{value} jam',
    },
    devices: {
        title: 'Perangkat WhatsApp',
        description: 'Status terakhir yang tercatat untuk tiap channel.',
        connected: 'Tercatat terhubung',
        disconnected: 'Tidak terhubung',
        empty: 'Hubungkan nomor WhatsApp untuk melihat statusnya di sini.',
        connectCta: 'Hubungkan WhatsApp',
        lastSeen: 'aktif {time}',
        noActivity: 'belum ada aktivitas',
    },
    tools: {
        title: 'Aksi AI',
        description: 'Aksi yang dijalankan AI saat membalas, {period}.',
        empty: 'Aksi yang dijalankan AI saat membalas, seperti mengirim gambar atau bertanya ke agen lain, muncul di sini.',
        succeeded: '{count} berhasil',
        failed: '{count} gagal',
        names: {
            sendImage: 'Kirim gambar',
            askOtherAgent: 'Tanya agen lain',
            escalateToHuman: 'Alihkan ke tim',
        },
    },
};

import type { Messages } from '@/lib/i18n/types';
import type { channels as en } from '../en/channels';

// Channels screen (src/app/channels).
// Typed against ../en/channels.ts, so a missing or extra key is a compile error.
export const channels: Messages<typeof en> = {
    header: {
        title: 'Channel terhubung',
        subtitle: 'Kelola nomor WhatsApp yang terhubung ke ruang kerja Anda.',
    },
    routing: {
        label: 'Agen yang ditugaskan',
        // humanOnly/allAgents/chooseAgents fill a select only ~150px wide in a 4-column card, so keep them short;
        // the summary line under the select explains how messages are routed.
        humanOnly: 'Ditangani tim',
        allAgents: 'Semua agen',
        chooseAgents: 'Agen pilihan',
        singleAgent: 'Satu agen',
        routeAmong: 'Agen yang membalas',
        noAgents: 'Belum ada agen. Buat agen terlebih dahulu.',
        scopedSummary: 'Pesan dibagi ke {count} agen pilihan.',
        autoSummary: 'Pesan dibagi otomatis ke agen yang paling sesuai.',
    },
    fallback: {
        label: 'Nomor cadangan',
        placeholder: '6281234567890 (wajib)',
        required: 'Wajib diisi sebelum balasan AI diaktifkan.',
    },
    replies: {
        label: 'Balasan AI',
        testMode: 'Mode uji',
        live: 'Aktif',
        testModeHint: 'Hanya membalas nomor yang diizinkan.',
        liveHint: 'Membalas semua orang.',
        turnOffTestMode: 'Matikan mode uji (AI membalas semua orang)',
        turnOnTestMode: 'Nyalakan mode uji',
    },
    sync: {
        // The status and the button share one 11px row about 170px wide; longer text is clipped mid-word.
        // resyncTitle (the tooltip) carries the full meaning.
        running: 'Sinkronisasi…',
        done: 'Sudah sinkron',
        pending: 'Belum sinkron',
        resync: 'Sinkronkan',
        resyncTitle: 'Ambil ulang riwayat percakapan dari WhatsApp',
    },
    add: {
        title: 'Tambah nomor WhatsApp',
        description: 'Hubungkan nomor lain ke ruang kerja Anda.',
        connect: 'Hubungkan WhatsApp',
        nameTitle: 'Beri nama channel',
        nameDescription: 'Beri nama yang mudah dikenali untuk koneksi ini.',
        namePlaceholder: 'mis. CS, Penjualan...',
        generateQr: 'Buat kode QR',
    },
    qr: {
        title: 'Pindai kode QR',
        alt: 'Kode QR WhatsApp',
        instructions: 'Pindai di WhatsApp → <b>Perangkat tertaut</b>',
    },
    confirm: {
        goLiveMessage: 'Aktifkan balasan AI? AI Anda akan mulai membalas SEMUA pesan WhatsApp yang masuk ke nomor ini, bukan hanya pesan dari nomor uji yang Anda izinkan.',
        goLiveLabel: 'Aktifkan',
    },
    toast: {
        testModeOn: 'Mode uji aktif. AI hanya membalas nomor yang diizinkan.',
        liveOn: 'Balasan AI aktif. AI sekarang membalas semua orang.',
    },
    errors: {
        qrFailed: 'Gagal memuat kode QR. Tunggu sebentar, lalu coba lagi.',
        disconnectFailed: 'Gagal memutuskan koneksi',
        assignFailed: 'Gagal menugaskan agen AI',
        pickAgent: 'Pilih minimal satu agen untuk pembagian pesan.',
        routingFailed: 'Gagal memperbarui pembagian ke agen',
        fallbackFailed: 'Gagal menyimpan nomor cadangan',
        fallbackRequired: 'Isi nomor cadangan sebelum mengaktifkan balasan AI. AI perlu nomor tim untuk mengalihkan percakapan.',
        testModeFailed: 'Gagal mengubah mode uji',
        resyncUnavailable: 'Sinkronisasi riwayat tidak tersedia untuk channel ini. Hubungkan ulang dengan memindai kode QR.',
        resyncNotFound: 'Channel ini tidak ditemukan. Muat ulang halaman, lalu coba lagi.',
        resyncFailed: 'Gagal memulai sinkronisasi riwayat. Silakan coba lagi.',
    },
};

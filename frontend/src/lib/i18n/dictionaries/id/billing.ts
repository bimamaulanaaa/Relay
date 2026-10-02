import type { Messages } from '@/lib/i18n/types';
import type { billing as en } from '../en/billing';

// Typed against ../en/billing.ts, so a missing or extra key is a compile error.
export const billing: Messages<typeof en> = {
    page: {
        subtitle: 'Paket Anda saat ini, batas pemakaian, dan pilihan untuk meningkatkan paket.',
        loading: 'Memuat paket…',
    },
    current: {
        plan: 'Paket saat ini',
        activeUntil: 'Berlaku hingga {date}',
        status: {
            pastDue: 'Pembayaran terakhir gagal',
            cancelled: 'Dibatalkan',
            inactive: 'Tidak aktif',
        },
    },
    plans: {
        free: 'Gratis',
        mostPopular: 'Paling populer',
        starter: { tagline: 'Coba Relay dengan WhatsApp pribadi Anda.' },
        pro: { tagline: 'Untuk usaha kecil yang memakai 1–3 nomor WhatsApp.' },
        business: { tagline: 'Untuk tim dan usaha dengan banyak cabang.' },
    },
    features: {
        waNumbers: '{shown} nomor WhatsApp',
        waNumbersUnlimited: 'Nomor WhatsApp tanpa batas',
        agents: '{shown} agen AI',
        agentsUnlimited: 'Agen AI tanpa batas',
        conversations: '{shown} percakapan/bulan',
        conversationsUnlimited: 'Percakapan tanpa batas',
        customTools: 'Integrasi kustom',
        googleIntegrations: 'Integrasi Google Workspace',
        routing: 'Pembagian ke agen',
        comingSoon: 'segera hadir',
    },
    actions: {
        downgrade: 'Turunkan paket',
        downgradeLater: 'Penurunan paket belum tersedia',
        redirecting: 'Mengalihkan…',
        upgradeTo: 'Tingkatkan ke {plan}',
    },
    footer: {
        processedBy: 'Pembayaran diproses oleh iPaymu. Anda akan diarahkan ke iPaymu untuk menyelesaikan transaksi.',
    },
    toast: {
        loadFailed: 'Gagal memuat info langganan',
    },
    checkoutErrors: {
        unconfigured: 'Pembayaran belum tersedia saat ini. Silakan hubungi tim dukungan kami.',
        gatewayUnavailable: 'Halaman pembayaran belum bisa dibuka saat ini. Silakan hubungi tim dukungan kami.',
        notPurchasable: 'Paket tersebut tidak dapat dibeli.',
        generic: 'Gagal memulai pembayaran. Silakan coba lagi.',
    },
    success: {
        title: 'Pembayaran berhasil',
        confirming: 'Mengonfirmasi pembayaran…',
        unlocked: 'Anda sekarang memakai paket <b>{plan}</b>. Semua fitur paket ini sudah bisa digunakan.',
        waiting: 'Menunggu konfirmasi pembayaran dari iPaymu. Biasanya hanya perlu beberapa detik.',
        goToInbox: 'Buka Kotak Masuk',
    },
    failed: {
        title: 'Pembayaran belum selesai',
        body: 'Pembayaran dibatalkan atau tidak berhasil. Anda tidak dikenai biaya apa pun.',
        tryAgain: 'Coba lagi',
        backToInbox: 'Kembali ke Kotak Masuk',
    },
};

import type { Messages } from '@/lib/i18n/types';
import type { billing as en } from '../en/billing';

// Typed against ../en/billing.ts, so a missing or extra key is a compile error.
export const billing: Messages<typeof en> = {
    page: {
        subtitle: 'Paket Anda saat ini, batas pemakaian, dan pilihan untuk meningkatkan paket.',
        loading: 'Memuat paket…',
        loadError: 'Paket Anda dan daftar paket belum bisa dimuat.',
    },
    current: {
        plan: 'Paket saat ini',
        planLabel: 'Paket',
        priceLabel: 'Biaya',
        endLabel: 'Berlaku hingga',
        activeUntil: 'Berlaku hingga {date}',
        // Notice in the current-plan card while the status is past_due. The
        // backend then serves Starter ({plan}), and nothing is owed.
        pastDue: {
            title: 'Pembayaran terakhir tidak berhasil',
            body: 'Anda tetap di paket {plan} dan tidak punya tagihan. Untuk meningkatkan paket, pilih paket di bawah lalu bayar lagi.',
        },
        status: {
            pastDue: 'Pembayaran terakhir gagal',
            cancelled: 'Dibatalkan',
            inactive: 'Tidak aktif',
        },
    },
    plans: {
        heading: 'Bandingkan paket',
        free: 'Gratis',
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
        notIncluded: 'tidak termasuk',
        comingSoon: {
            both: 'Segera hadir: integrasi kustom dan Google Workspace',
            customTools: 'Segera hadir: integrasi kustom',
            google: 'Segera hadir: integrasi Google Workspace',
        },
    },
    actions: {
        downgrade: 'Turunkan paket',
        downgradeLater: 'Pindah ke paket yang lebih rendah belum tersedia.',
        currentNote: 'Ini paket Anda saat ini.',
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
        unlocked: 'Paket <b>{plan}</b> Anda sudah aktif.',
        waiting: 'Menunggu konfirmasi pembayaran dari iPaymu. Biasanya hanya perlu beberapa detik.',
        checking: 'Memeriksa status pembayaran…',
        slow: 'iPaymu belum mengonfirmasi pembayaran. Jika Anda sudah membayar, periksa lagi sebentar lagi.',
        checkAgain: 'Periksa lagi',
        goToInbox: 'Buka Kotak Masuk',
    },
    failed: {
        title: 'Pembayaran belum selesai',
        body: 'Pembayaran dibatalkan atau tidak berhasil. Anda tidak dikenai biaya apa pun.',
        tryAgain: 'Coba lagi',
        backToInbox: 'Kembali ke Kotak Masuk',
    },
    result: {
        homeLink: 'Beranda Relay',
    },
};

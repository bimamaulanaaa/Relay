import type { Messages } from '@/lib/i18n/types';
import type { common as en } from '../en/common';

export const common: Messages<typeof en> = {
    meta: {
        title: 'Relay - Percakapan pelanggan dengan AI',
        description: 'Kotak Masuk WhatsApp tempat agen AI membalas pelanggan Anda, dan tim Anda bisa mengambil alih kapan saja.',
    },
    actions: {
        save: 'Simpan',
        cancel: 'Batal',
        delete: 'Hapus',
        edit: 'Ubah',
        create: 'Buat',
        close: 'Tutup',
        back: 'Kembali',
        next: 'Lanjut',
        continue: 'Lanjutkan',
        retry: 'Coba lagi',
        search: 'Cari',
        upload: 'Unggah',
        copy: 'Salin',
        copied: 'Disalin',
        confirm: 'Konfirmasi',
        dismiss: 'Tutup',
        connect: 'Hubungkan',
        disconnect: 'Putuskan',
        upgrade: 'Tingkatkan paket',
    },
    status: {
        loading: 'Memuat…',
        active: 'Aktif',
        draft: 'Draf',
        connected: 'Terhubung',
        disconnected: 'Terputus',
        comingSoon: 'Segera hadir',
        unlimited: 'Tanpa batas',
    },
    units: {
        perMonth: '/bulan',
    },
    errors: {
        generic: 'Terjadi kesalahan. Silakan coba lagi.',
        network: 'Tidak dapat terhubung ke server. Periksa koneksi Anda, lalu coba lagi.',
    },
    theme: {
        toggle: 'Ganti tema',
        switchToLight: 'Beralih ke mode terang',
        switchToDark: 'Beralih ke mode gelap',
        'light': 'Mode terang',
        'dark': 'Mode gelap',
    },
    language: {
        label: 'Bahasa',
        change: 'Ganti bahasa',
        description: 'Pilih bahasa tampilan Relay.',
    },
    planGate: {
        generic: 'Paket Anda saat ini belum mendukung fitur ini. Tingkatkan paket untuk melanjutkan.',
        limitReached: 'Anda sudah mencapai batas paket Anda. Tingkatkan paket untuk menambah lagi.',
        featureLocked: 'Fitur ini tersedia mulai paket {plan}.',
    },
    googleSignIn: {
        continue: 'Lanjutkan dengan Google',
        busy: 'Sedang masuk…',
        cancelled: 'Proses masuk dibatalkan.',
        popupBlocked: 'Jendela masuk Google diblokir. Izinkan pop-up untuk situs ini, lalu coba lagi.',
        accountExists: 'Email ini sudah terdaftar dengan kata sandi. Silakan masuk dengan kata sandi Anda.',
        failed: 'Gagal masuk dengan Google. Silakan coba lagi.',
    },
    editor: {
        expand: 'Buka layar penuh',
        // Screen-reader name of the button when the field is named: "Buka layar penuh: Instruksi".
        expandNamed: 'Buka layar penuh: {name}',
        defaultTitle: 'Ubah',
        collapse: 'Tutup layar penuh',
    },
    legalPage: {
        lastUpdated: 'Terakhir diperbarui: {date}',
    },
    links: {
        home: 'Beranda',
        privacy: 'Kebijakan privasi',
        terms: 'Syarat dan ketentuan',
        refund: 'Kebijakan pengembalian dana',
        faq: 'FAQ',
        contact: 'Hubungi kami',
    },
};

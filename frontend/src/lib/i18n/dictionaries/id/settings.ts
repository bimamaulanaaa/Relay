import type { Messages } from '@/lib/i18n/types';
import type { settings as en } from '../en/settings';

// Typed against ../en/settings.ts, so a missing or extra key is a compile error.
export const settings: Messages<typeof en> = {
    loading: 'Memuat pengaturan…',
    header: {
        title: 'Pengaturan',
        subtitle: 'Kelola profil, ruang kerja, dan data Anda.',
    },
    tabs: {
        profile: 'Profil',
        workspace: 'Ruang kerja',
        security: 'Data & keamanan',
    },
    actions: {
        saveChanges: 'Simpan perubahan',
    },
    toast: {
        loadFailed: 'Gagal memuat pengaturan',
    },
    profile: {
        title: 'Profil',
        subtitle: 'Detail akun pribadi Anda.',
        nameLabel: 'Nama lengkap',
        emailLabel: 'Email',
        emailHint: 'Mengikuti akun yang Anda pakai untuk masuk. Hubungi tim dukungan untuk mengubahnya.',
        toast: {
            saved: 'Profil diperbarui',
            saveFailed: 'Profil gagal diperbarui',
            resetSent: 'Email untuk mengatur ulang kata sandi sudah dikirim',
            resetFailed: 'Email untuk mengatur ulang kata sandi gagal dikirim',
        },
    },
    appLanguage: {
        title: 'Bahasa aplikasi',
        subtitle: 'Pilih bahasa tampilan Relay di browser ini.',
        hint: 'Pengaturan ini tidak mengubah bahasa balasan agen AI Anda. Atur bahasa balasan di tab Ruang kerja.',
    },
    account: {
        title: 'Keamanan',
        subtitle: 'Kata sandi dan sesi masuk.',
        passwordTitle: 'Ganti kata sandi',
        passwordHint: 'Kami kirim tautan atur ulang lewat email.',
        sendReset: 'Kirim tautan',
        resetSent: 'Email terkirim',
        signOutTitle: 'Keluar',
        signOutHint: 'Anda akan diarahkan ke halaman masuk.',
        signOut: 'Keluar',
    },
    workspace: {
        title: 'Ruang kerja',
        subtitle: 'Pengaturan yang berlaku untuk semua orang di ruang kerja ini.',
        nameLabel: 'Nama ruang kerja',
        aiLanguageLabel: 'Bahasa utama AI',
        aiLanguageHint: 'Bahasa yang dipakai agen AI Anda saat membalas, kecuali diatur lain.',
        aiLanguages: {
            en: 'Bahasa Inggris',
            id: 'Bahasa Indonesia',
            auto: 'Ikuti bahasa pelanggan',
        },
        timezoneLabel: 'Zona waktu',
        timezoneHint: 'Dipakai untuk jam kerja dan ringkasan harian.',
        timezones: {
            jakarta: 'Jakarta (WIB, UTC+7)',
            makassar: 'Makassar (WITA, UTC+8)',
            jayapura: 'Jayapura (WIT, UTC+9)',
            singapore: 'Singapura (UTC+8)',
            kualaLumpur: 'Kuala Lumpur (UTC+8)',
            utc: 'UTC',
        },
        toast: {
            saved: 'Ruang kerja diperbarui',
            saveFailed: 'Ruang kerja gagal diperbarui',
        },
    },
    data: {
        title: 'Data yang disimpan Relay',
        subtitle: 'Kami terbuka sepenuhnya soal data Anda.',
        weStore: 'Yang kami simpan',
        weDontStore: 'Yang tidak kami simpan',
        stored: {
            messages: 'Pesan WhatsApp yang masuk ke nomor bisnis Anda setelah terhubung',
            contacts: 'Nomor dan nama orang yang mengirim pesan kepada Anda',
            replies: 'Balasan dari AI dan balasan dari tim Anda',
            documents: 'Dokumen yang Anda unggah untuk melatih agen',
        },
        notStored: {
            personalChats: 'Percakapan WhatsApp pribadi Anda',
            profilePhotos: 'Foto profil kontak',
            oldHistory: 'Riwayat pesan dari sebelum WhatsApp terhubung',
            credentials: 'Kata sandi atau data masuk WhatsApp Anda',
        },
        isolation: 'Data Anda disimpan terpisah — ruang kerja Relay lain tidak bisa melihatnya.',
    },
    reset: {
        title: 'Kosongkan percakapan',
        subtitle: 'Hapus riwayat pesan tanpa mengubah pengaturan Anda.',
        description: 'Menghapus semua percakapan dan pesan. Agen, dokumen, dan WhatsApp yang terhubung tetap ada.',
        deleteAll: 'Hapus semua pesan',
        confirmTitle: 'Hapus semua percakapan?',
        confirmMessage:
            'Semua percakapan dan pesan di ruang kerja ini akan dihapus permanen. Agen AI, dokumen, dan koneksi WhatsApp Anda tetap ada.',
        toast: {
            done: 'Semua percakapan dihapus',
            failed: 'Percakapan gagal dihapus',
        },
    },
    danger: {
        title: 'Zona berbahaya',
        description: 'Hapus permanen ruang kerja, semua data, dan akun Relay Anda. Tindakan ini tidak bisa dibatalkan.',
        deleteWorkspace: 'Hapus ruang kerja permanen',
        confirmTitle: 'Hapus ruang kerja ini?',
        confirmMessage:
            'Ruang kerja, agen, percakapan, dokumen, file yang diunggah, dan akun Relay Anda akan dihapus permanen. Tindakan ini tidak bisa dibatalkan.',
        finalTitle: 'Anda benar-benar yakin?',
        finalMessage:
            'Setelah ini tidak ada jalan kembali. Anda akan otomatis keluar dari akun. Untuk memakai Relay lagi, Anda harus daftar dari awal.',
        finalConfirm: 'Ya, hapus semuanya',
        toast: {
            done: 'Ruang kerja dihapus',
            failed: 'Ruang kerja gagal dihapus',
        },
    },
};

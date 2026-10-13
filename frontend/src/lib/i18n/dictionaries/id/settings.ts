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
        label: 'Bagian pengaturan',
        profile: 'Profil',
        workspace: 'Ruang kerja',
        security: 'Data',
    },
    actions: {
        saveChanges: 'Simpan perubahan',
        saving: 'Menyimpan…',
        noChanges: 'Belum ada perubahan untuk disimpan.',
    },
    toast: {
        loadFailed: 'Pengaturan gagal dimuat. Periksa koneksi Anda, lalu coba lagi.',
    },
    profile: {
        title: 'Profil',
        subtitle: 'Detail akun pribadi Anda.',
        nameLabel: 'Nama lengkap',
        namePlaceholder: 'mis. Budi Santoso',
        nameRequired: 'Isi nama Anda untuk menyimpan.',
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
        title: 'Akun',
        subtitle: 'Kata sandi dan sesi masuk di browser ini.',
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
        namePlaceholder: 'mis. Toko Sinar Jaya',
        nameRequired: 'Isi nama ruang kerja untuk menyimpan.',
        aiLanguageLabel: 'Bahasa utama AI',
        aiLanguageHint: 'Bahasa yang dipakai agen AI Anda saat membalas, kecuali diatur lain.',
        aiLanguages: {
            en: 'Bahasa Inggris',
            id: 'Bahasa Indonesia',
            auto: 'Ikuti bahasa pelanggan',
        },
        timezoneLabel: 'Zona waktu',
        timezoneHint: 'Zona waktu ruang kerja Anda.',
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
        subtitle: 'Untuk setiap nomor WhatsApp yang Anda hubungkan ke Relay.',
        weStore: 'Yang kami simpan',
        weDontStore: 'Yang tidak kami simpan',
        stored: {
            messages: 'Chat satu lawan satu di nomor yang terhubung: riwayat chat yang disalin dari WhatsApp saat Anda menghubungkan, dan setiap pesan baru setelahnya',
            contacts: 'Nama, nomor, dan tautan foto profil WhatsApp orang-orang di chat tersebut',
            replies: 'Balasan yang dikirim AI dan tim Anda',
            documents: 'Dokumen yang Anda unggah sebagai pengetahuan bisnis untuk agen',
        },
        notStored: {
            otherNumbers: 'Chat di nomor WhatsApp yang tidak Anda hubungkan',
            groups: 'Chat grup',
            credentials: 'PIN atau kode verifikasi WhatsApp Anda',
        },
        isolation: 'Data Anda disimpan terpisah dari ruang kerja lain. Ruang kerja Relay lain tidak bisa melihatnya.',
    },
    reset: {
        title: 'Kosongkan percakapan',
        description: 'Menghapus semua percakapan dan pesan di Relay. Agen, dokumen, dan WhatsApp yang terhubung tetap ada, dan chat di ponsel Anda tidak tersentuh.',
        deleteAll: 'Hapus semua pesan',
        deleting: 'Menghapus pesan…',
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
        notice: 'Tindakan di sini menghapus data dari Relay secara permanen dan tidak bisa dibatalkan.',
        workspaceTitle: 'Hapus ruang kerja dan akun',
        description: 'Menghapus ruang kerja ini, semua datanya, dan akun Relay Anda.',
        deleteWorkspace: 'Hapus ruang kerja',
        deleting: 'Menghapus ruang kerja…',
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

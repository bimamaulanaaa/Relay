import type { Messages } from '@/lib/i18n/types';
import type { inbox as en } from '../en/inbox';

// Typed against ../en/inbox.ts, so a missing or extra key is a compile error.
export const inbox: Messages<typeof en> = {
    header: {
        channelSettings: 'Pengaturan channel',
        allChannels: 'Semua channel',
        searchPlaceholder: 'Cari kontak...',
    },
    list: {
        loading: 'Memuat percakapan...',
        empty: 'Kotak Masuk Anda masih kosong.',
        noResults: 'Kontak tidak ditemukan.',
        aiTyping: 'AI sedang mengetik...',
        attachment: 'Lampiran',
        photo: 'Foto',
        video: 'Video',
    },
    chat: {
        renameContact: 'Ubah nama kontak',
        today: 'Hari ini',
        yesterday: 'Kemarin',
        mediaAlt: 'media',
        thinking: '{name} sedang berpikir',
    },
    composer: {
        placeholder: 'Tulis pesan Anda...',
        uploading: 'Mengunggah file...',
        previewAlt: 'pratinjau',
        fileSize: '{size} MB',
    },
    empty: {
        title: 'Selamat datang di Kotak Masuk Anda',
        description: 'Pilih percakapan di daftar sebelah kiri untuk mulai membalas otomatis dengan AI.',
    },
    excluded: {
        title: 'Tidak dibalas AI',
        description: 'Centang kontak yang tidak perlu dibalas AI.',
        selected: '{count} dipilih',
        searchPlaceholder: 'Cari kontak...',
        selectAll: 'Pilih semua ({total})',
        selectAllPartial: 'Pilih semua ({checked}/{total})',
        deselectAll: 'Batalkan semua pilihan ({total})',
        noConversations: 'Belum ada percakapan di channel ini. Hubungkan atau sinkronkan ulang channel-nya, lalu kembali ke sini.',
        noMatches: 'Tidak ada kontak yang cocok dengan pencarian Anda.',
    },
    newChat: {
        title: 'Mulai percakapan baru',
        manualNumber: 'Masukkan nomor',
        phonePlaceholder: 'mis. 6281234...',
        start: 'Mulai',
        loadingContacts: 'Memuat kontak dari WhatsApp...',
        syncedContacts: 'Kontak WhatsApp',
        unknownContact: 'Tanpa nama',
    },
    contact: {
        title: 'Profil kontak',
        phone: 'Nomor telepon',
        platform: 'Platform',
        channel: 'Nama channel',
        lastSeen: 'Terakhir aktif',
        unknownPhone: 'Tidak diketahui',
        primaryChannel: 'Utama',
        noMessagesYet: 'Belum ada pesan',
    },
    status: {
        open: 'Terbuka',
        resolved: 'Selesai',
        humanTakeover: 'Ditangani tim',
        unknown: 'Tidak diketahui',
    },
    channelType: {
        whatsappWeb: 'WhatsApp Web',
        whatsappBusiness: 'WhatsApp Business',
        instagram: 'Instagram',
        other: 'Channel lain',
    },
    toast: {
        selectChannelFirst: 'Pilih channel terlebih dahulu untuk mengubah pengaturannya.',
        settingsLoadFailed: 'Gagal memuat pengaturan.',
        settingsSaved: 'Pengaturan disimpan.',
        settingsSaveFailed: 'Gagal menyimpan pengaturan.',
        needWhatsAppChannel: 'Hubungkan atau pilih channel WhatsApp terlebih dahulu.',
        startChatFailed: 'Gagal memulai percakapan dengan {phone}',
        startChatCheckNumber: 'Percakapan dengan {phone} belum bisa dimulai. Periksa nomornya, lalu coba lagi.',
    },
};

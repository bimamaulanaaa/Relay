import type { Messages } from '@/lib/i18n/types';
import type { channels as en } from '../en/channels';

// Channels screen (src/app/channels).
// Typed against ../en/channels.ts, so a missing or extra key is a compile error.
// Judul halaman memakai label menu (nav.channels).
export const channels: Messages<typeof en> = {
    header: {
        subtitle: 'Atur nomor WhatsApp yang terhubung ke Relay.',
    },
    status: {
        checking: 'Memeriksa…',
        unknown: 'Status belum diketahui',
    },
    card: {
        offlineTitle: 'Pesan baru tidak masuk',
        offlineBody: 'Periksa Perangkat tertaut di WhatsApp ponsel Anda, atau putuskan nomor ini lalu hubungkan lagi dengan kode QR baru.',
    },
    routing: {
        label: 'Yang membalas',
        // Pilihan dibuat pendek: di ponsel lebar select sekitar 250px. Petunjuk di bawahnya yang menjelaskan.
        humanOnly: 'Tim saja, tanpa AI',
        allAgents: 'Semua agen',
        chooseAgents: 'Beberapa agen pilihan',
        singleAgent: 'Satu agen',
        humanHint: 'AI tidak membalas di nomor ini. Tim Anda membalas dari Kotak Masuk.',
        agentHint: '{agent} membalas semua pesan di nomor ini.',
        autoHint: 'Relay memilih agen yang paling sesuai untuk tiap percakapan.',
        scopedHint: 'Relay memilih di antara {count} agen pilihan Anda untuk tiap percakapan.',
        routeAmong: 'Agen yang boleh membalas',
        noAgents: 'Belum ada agen. Buat agen dulu di menu Agen AI.',
    },
    fallback: {
        label: 'Nomor cadangan',
        placeholder: '6281234567890',
        hint: 'Relay mengirim pemberitahuan WhatsApp ke nomor ini saat AI mengalihkan percakapan ke tim.',
        requiredHint: 'Wajib diisi sebelum mode uji dimatikan, supaya AI bisa mengalihkan percakapan ke tim Anda.',
    },
    replies: {
        testMode: 'Mode uji',
        testModeHint: 'AI hanya membalas nomor uji berikut:',
        // Shown when test mode is on but no test number has been allowed yet.
        testModeEmpty: 'Belum ada nomor uji, jadi AI belum membalas siapa pun. Matikan mode uji saat Anda siap.',
        testNumbers: 'Nomor uji',
        liveHint: 'AI membalas semua pelanggan yang menghubungi nomor ini.',
        humanOnlyHint: 'AI tidak membalas di nomor ini, jadi mode uji belum berpengaruh.',
    },
    sync: {
        running: 'Menyinkronkan riwayat chat…',
        done: 'Riwayat chat sudah sinkron',
        pending: 'Riwayat chat belum sinkron',
        resync: 'Sinkronkan ulang',
    },
    add: {
        connect: 'Hubungkan WhatsApp',
        title: 'Hubungkan nomor WhatsApp',
        description: 'Beri nama nomor ini, lalu pindai kode QR dengan ponsel Anda.',
        nameLabel: 'Nama channel',
        nameHint: 'Untuk membedakan nomor ini di Relay.',
        namePlaceholder: 'mis. CS Toko Sinar Jaya',
        generateQr: 'Tampilkan kode QR',
        generatingQr: 'Membuat kode QR…',
        empty: 'Hubungkan nomor WhatsApp bisnis Anda supaya pesan pelanggan masuk ke Kotak Masuk dan bisa dibalas AI.',
    },
    privacy: {
        title: 'Sebelum memindai',
        linked: 'Relay tersambung sebagai perangkat tertaut, seperti WhatsApp Web. Ponsel Anda tetap bisa dipakai.',
        history: 'Riwayat chat disalin ke Kotak Masuk, lalu pesan baru ikut tersimpan.',
        testMode: 'Nomor baru dimulai dalam mode uji, jadi AI belum membalas pelanggan.',
        unlink: 'Putuskan kapan saja di sini, atau dari Perangkat tertaut di ponsel.',
        // Judul sama dengan langkah onboarding (onboarding.unofficialTitle).
        riskTitle: 'Bukan WhatsApp Business API resmi',
        risk: 'WhatsApp bisa membatasi atau memblokir nomor yang terhubung dengan cara ini. Baca <terms>Syarat dan ketentuan</terms>.',
    },
    limit: {
        title: 'Batas nomor di paket Anda sudah tercapai',
        body: 'Putuskan nomor yang tidak dipakai lagi, atau tingkatkan paket untuk menghubungkan nomor lain.',
    },
    qr: {
        title: 'Pindai kode QR',
        description: 'Untuk {name}',
        alt: 'Kode QR WhatsApp',
        step1: 'Buka WhatsApp di ponsel yang memakai nomor ini.',
        step2: 'Buka <b>Setelan</b> (iPhone) atau menu titik tiga (Android), lalu pilih <b>Perangkat tertaut</b>.',
        step3: 'Ketuk <b>Tautkan perangkat</b>, lalu arahkan kamera ke kode ini.',
        waiting: 'Menunggu pemindaian…',
        refreshHint: 'Kode ini diperbarui otomatis. Halaman akan berubah sendiri setelah nomor terhubung.',
        // Hanya tampil di layar seukuran ponsel: kode QR di layar ini tidak bisa dipindai oleh ponsel yang sama.
        otherDevice: 'Pindai dengan ponsel yang memakai nomor ini. Kalau nomornya ada di ponsel ini, buka halaman ini di komputer.',
        expired: 'Kode QR ini sudah kedaluwarsa. Buat kode baru untuk menghubungkan nomor.',
        broken: 'Kode QR tidak bisa ditampilkan. Buat kode baru untuk mencoba lagi.',
        newCode: 'Buat kode QR baru',
    },
    confirm: {
        goLiveTitle: 'Aktifkan balasan AI untuk semua pelanggan?',
        goLiveMessage: 'AI akan membalas semua orang yang mengirim pesan ke {name}, bukan hanya nomor uji. Anda bisa menyalakan mode uji lagi kapan saja.',
        goLiveLabel: 'Aktifkan',
        disconnectTitle: 'Putuskan {name}?',
        disconnectMessage: 'Relay keluar dari WhatsApp di nomor ini: pesan baru tidak masuk dan AI berhenti membalas. Percakapan yang sudah ada tetap tersimpan di Kotak Masuk. Untuk memakai nomor ini lagi, pindai kode QR baru.',
        resyncTitle: 'Sinkronkan ulang riwayat chat?',
        resyncMessage: 'Relay mengambil lagi riwayat chat dari WhatsApp dan hanya menambahkan pesan yang belum ada. Tidak ada pesan di Kotak Masuk yang dihapus. Proses ini bisa memakan waktu beberapa menit.',
        resyncLabel: 'Sinkronkan ulang',
    },
    toast: {
        testModeOn: 'Mode uji menyala. AI hanya membalas nomor uji.',
        liveOn: 'Mode uji mati. AI sekarang membalas semua pelanggan.',
        fallbackSaved: 'Nomor cadangan disimpan.',
        fallbackRemoved: 'Nomor cadangan dihapus.',
        routingSaved: 'Pengaturan balasan disimpan.',
        disconnected: '{name} sudah diputuskan.',
    },
    errors: {
        loadFailed: 'Daftar nomor tidak bisa dimuat. Periksa koneksi Anda, lalu coba lagi.',
        qrFailed: 'Kode QR belum bisa dibuat. Tunggu sebentar, lalu coba lagi.',
        disconnectFailed: 'Nomor ini belum bisa diputuskan. Silakan coba lagi.',
        assignFailed: 'Pilihan yang membalas belum tersimpan. Silakan coba lagi.',
        pickAgent: 'Pilih minimal satu agen.',
        routingFailed: 'Agen pilihan belum tersimpan. Silakan coba lagi.',
        fallbackFailed: 'Nomor cadangan belum tersimpan. Silakan coba lagi.',
        fallbackRequired: 'Isi nomor cadangan dulu. AI perlu nomor tim untuk mengalihkan percakapan.',
        testModeFailed: 'Mode uji belum berubah. Silakan coba lagi.',
        resyncUnavailable: 'Sinkronisasi riwayat tidak tersedia untuk channel ini. Hubungkan ulang dengan memindai kode QR.',
        resyncNotFound: 'Channel ini tidak ditemukan. Muat ulang halaman, lalu coba lagi.',
        resyncFailed: 'Gagal memulai sinkronisasi riwayat. Silakan coba lagi.',
    },
};

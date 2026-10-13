import type { Messages } from '@/lib/i18n/types';
import type { onboarding as en } from '../en/onboarding';

// Onboarding wizard (src/app/onboarding).
// Typed against ../en/onboarding.ts, so a missing or extra key is a compile error.
export const onboarding: Messages<typeof en> = {
    header: {
        skip: 'Lewati penyiapan',
        // Phone-width label for the same action.
        skipShort: 'Lewati',
    },
    progress: {
        step: 'Langkah {current} dari {total}: {name}',
        stepShort: 'Langkah {current} dari {total}',
        stages: {
            build: 'Buat agen AI',
            connect: 'Hubungkan WhatsApp',
            test: 'Uji coba',
            live: 'Aktifkan AI',
        },
    },
    welcome: {
        title: 'Selamat datang di Relay',
        subtitle: 'Siapkan agen AI yang membalas pelanggan Anda di WhatsApp, dalam empat langkah.',
        steps: {
            build: 'Ceritakan bisnis Anda lewat chat, atau pilih template dan isi formulir singkat.',
            connect: 'Pindai kode QR dengan ponsel yang memakai nomor bisnis Anda, seperti saat menautkan WhatsApp Web.',
            test: 'Kirim pesan ke nomor bisnis dari ponsel lain dan periksa balasannya. Selama uji coba, AI hanya membalas nomor itu.',
            live: 'Aktifkan AI untuk semua pelanggan saat Anda siap. Sampai saat itu, AI tetap di mode uji.',
        },
        start: 'Mulai penyiapan',
    },
    method: {
        title: 'Pilih cara membuat agen',
        subtitle: 'Apa pun pilihannya, agen bisa Anda ubah nanti di menu Agen AI.',
        languageLabel: 'Bahasa balasan AI',
        languageHint: 'Ikuti pelanggan: AI membalas dalam bahasa yang dipakai pelanggan.',
        languages: {
            indonesian: 'Bahasa Indonesia',
            english: 'Bahasa Inggris',
            auto: 'Ikuti pelanggan',
        },
        howLabel: 'Cara membuat agen',
        chatTitle: 'Buat lewat chat',
        chatText: 'Ceritakan bisnis Anda ke asisten kami. Asisten menyusun draf agen untuk Anda periksa.',
        templateTitle: 'Mulai dari template',
        templateText: 'Pilih peran (layanan pelanggan, penjualan, resepsionis), lalu isi formulir singkat.',
    },
    builder: {
        title: 'Buat agen lewat chat',
        subtitle: 'Jawab dengan bahasa sehari-hari. Asisten menyusun agen dari jawaban Anda.',
        greeting:
            'Halo, saya akan membantu Anda menyiapkan agen AI yang membalas pelanggan di WhatsApp. Ceritakan tentang bisnis Anda dan apa saja yang perlu ditangani agen, dengan kata-kata Anda sendiri. Anda juga bisa melampirkan dokumen atau gambar yang perlu diketahui agen.',
        attachedNote: 'File terlampir: {names}',
        creating: 'Membuat agen Anda…',
        reading: 'Membaca dokumen Anda…',
        thinking: 'Menyusun balasan…',
        defaultAgentName: 'Asisten Saya',
        composerLabel: 'Pesan untuk asisten',
        sendLabel: 'Kirim',
        captionLabel: 'Kapan agen perlu mengirim gambar ini?',
        captionPlaceholder: 'mis. saat pelanggan menanyakan tabel ukuran',
        removeAttachment: 'Hapus {name}',
        attachTitle: 'Lampirkan dokumen atau gambar',
        inputPlaceholder: 'Tulis pesan…',
        hint: 'Jangan bagikan kata sandi atau kunci API di sini. File yang dilampirkan ditambahkan ke agen setelah agen dibuat.',
        hintIntegrations:
            'Jangan bagikan kata sandi atau kunci API di sini, karena Anda akan menghubungkannya dengan aman nanti. File yang dilampirkan ditambahkan ke agen setelah agen dibuat.',
        draftLabel: 'Draf agen',
        draftPending: 'Draf agen muncul di sini setelah asisten cukup memahami bisnis Anda. Setelah itu, Anda bisa membuat agennya.',
        showInstructions: 'Lihat instruksi',
        createFromDraft: 'Buat agen',
    },
    picker: {
        title: 'Apa tugas agen Anda?',
        subtitle: 'Pilih peran yang paling mendekati. Anda bisa mengubahnya nanti.',
    },
    questions: {
        title: 'Ceritakan sedikit tentang {role} Anda',
        subtitle: 'Cukup pakai bahasa sehari-hari. AI memakai jawaban ini untuk membalas seperti Anda.',
        submit: 'Buat agen',
        submitting: 'Membuat agen…',
        roles: {
            support: 'layanan pelanggan',
            sales: 'asisten penjualan',
            receptionist: 'resepsionis',
            custom: 'agen AI',
        },
    },
    connect: {
        defaultChannelName: 'WhatsApp Saya',
        title: 'Hubungkan WhatsApp Anda',
        intro: 'Pindai kode QR dengan ponsel yang memakai nomor bisnis Anda. Relay tersambung sebagai perangkat tertaut, sama seperti WhatsApp Web.',
        facts: {
            copiedLabel: 'Yang disimpan Relay',
            copiedText:
                'Chat pribadi di nomor ini, termasuk riwayatnya: nama, nomor, dan foto profil kontak, serta pesan beserta lampirannya. Semuanya tampil di Kotak Masuk.',
            ignoredLabel: 'Yang diabaikan Relay',
            ignoredText: 'Chat grup. Relay tidak menyimpan dan tidak membalasnya.',
            repliesLabel: 'Balasan AI',
            repliesText:
                'AI mulai dalam mode uji dan hanya membalas satu nomor yang Anda pilih. Pesan lain tetap masuk ke Kotak Masuk, tanpa balasan AI.',
            disconnectLabel: 'Cara memutus',
            disconnectText:
                'Kapan saja di menu Channel, atau di ponsel lewat Perangkat tertaut. Percakapan yang sudah tersimpan tetap ada di Relay sampai Anda menghapusnya di Pengaturan.',
        },
        unofficialTitle: 'Bukan WhatsApp Business API resmi',
        unofficialText: 'WhatsApp dapat membatasi atau memblokir nomor yang terhubung dengan cara ini. <terms>Baca syarat dan ketentuan</terms>',
        showQr: 'Tampilkan kode QR',
        scanTitle: 'Pindai kode QR dengan WhatsApp',
        scanIntro: 'Gunakan ponsel yang memakai nomor bisnis Anda.',
        scanSteps: {
            open: 'Buka WhatsApp di ponsel.',
            menu: 'Ketuk Setelan (iPhone) atau menu ⋮ (Android), lalu Perangkat tertaut.',
            link: 'Ketuk Tautkan perangkat, lalu arahkan kamera ke kode ini.',
        },
        qrAlt: 'Kode QR untuk menautkan WhatsApp',
        sameDeviceHint:
            'Ponsel tidak bisa memindai kode di layarnya sendiri. Jika nomor bisnis ada di ponsel ini, buka halaman ini di komputer atau tablet.',
        waiting: 'Menunggu Anda memindai…',
        connected: 'WhatsApp terhubung',
        connectedWithPhone: 'WhatsApp +{phone} terhubung',
        syncing: 'Memuat percakapan lama Anda di latar belakang. Ini bisa memakan waktu beberapa menit.',
        testTitle: 'Siapkan uji coba',
        testText: 'Sampai Anda mengaktifkannya, AI hanya membalas nomor uji. Anda juga bisa langsung mengaktifkan AI.',
        testLabel: 'Nomor uji',
        testHint: 'Nomor WhatsApp lain untuk mengirim pesan uji, bukan nomor bisnis ini. Awali dengan kode negara.',
        phonePlaceholder: '6281234567890',
        fallbackLabel: 'Nomor cadangan',
        fallbackHelp: 'Jika AI tidak bisa membantu atau pelanggan ingin bicara dengan orang, percakapan dialihkan ke nomor ini.',
        fallbackError: 'Isi nomor cadangan dengan kode negara, mis. 6281234567890.',
        continueToTest: 'Lanjut ke uji coba',
        continueHint: 'Isi nomor uji dan nomor cadangan untuk lanjut ke uji coba.',
        goLiveNow: 'Aktifkan tanpa uji coba',
    },
    test: {
        title: 'Kirim pesan uji',
        instructions:
            'Dari <b>+{from}</b>, kirim pesan WhatsApp apa saja ke nomor bisnis Anda. Balasan AI akan masuk di ponsel uji.',
        instructionsWithPhone:
            'Dari <b>+{from}</b>, kirim pesan WhatsApp apa saja ke <b>+{to}</b>. Balasan AI akan masuk di ponsel uji.',
        waitingTitle: 'Menunggu pesan uji Anda…',
        waitingText: 'Halaman ini diperbarui sendiri begitu pesannya masuk.',
        success: 'Pesan uji diterima',
        successText: 'Relay menerima pesan Anda dan AI sedang menyiapkan balasan. Periksa balasannya di ponsel uji.',
        continue: 'Lanjutkan',
        skip: 'Lewati uji coba',
    },
    done: {
        title: 'Penyiapan selesai',
        text: 'AI Anda dalam <strong>mode uji</strong> dan hanya membalas nomor uji. Aktifkan saat Anda siap melayani pelanggan.',
        warningTitle: 'Setelah aktif, AI membalas semua chat pribadi',
        warningText:
            'Termasuk pesan dari teman dan keluarga. Chat grup tidak dibalas AI. Di Kotak Masuk, Anda bisa memilih kontak yang tidak perlu dibalas AI.',
        stayInTest: 'Tetap di mode uji',
        goLive: 'Aktifkan AI',
    },
    confirm: {
        goLiveNowTitle: 'Aktifkan tanpa uji coba?',
        goLiveNowMessage:
            'AI langsung membalas semua pesan baru di chat pribadi nomor ini. Anda bisa kembali ke mode uji kapan saja di menu Channel.',
        goLiveTitle: 'Aktifkan AI?',
        goLiveMessage:
            'AI mulai membalas semua pesan baru di chat pribadi nomor ini. Anda bisa kembali ke mode uji kapan saja di menu Channel.',
        goLive: 'Aktifkan AI',
    },
    toast: {
        agentCreated: 'Agen dibuat.',
        uploadFailed: 'Gagal mengunggah {name}. Anda bisa menambahkannya nanti di menu Agen AI.',
        pickTemplate: 'Pilih salah satu peran untuk melanjutkan.',
        live: 'AI aktif dan membalas chat pribadi di nomor ini.',
        stayingInTest: 'Tetap di mode uji. Anda bisa mengaktifkan AI nanti di menu Channel.',
    },
    errors: {
        createAgent: 'Agen gagal dibuat. Silakan coba lagi.',
        qr: 'Kode QR belum bisa dimuat. Coba lagi dalam beberapa saat.',
        channelNotFound: 'Channel belum ditemukan. Tunggu sebentar, lalu coba lagi.',
        saveChannel: 'Pengaturan channel gagal disimpan. Coba lagi.',
        fallbackRequired: 'Isi nomor cadangan terlebih dahulu. AI perlu nomor tim untuk mengalihkan percakapan.',
        invalidTestNumber: 'Masukkan nomor WhatsApp yang valid beserta kode negara, mis. 6281234567890.',
        goLive: 'AI gagal diaktifkan. Anda bisa mengaktifkannya nanti di menu Channel.',
        assistant: 'Asisten penyiapan tidak dapat dihubungi. Silakan coba lagi.',
    },
};

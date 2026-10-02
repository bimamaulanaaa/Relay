import type { Messages } from '@/lib/i18n/types';
import type { onboarding as en } from '../en/onboarding';

// Onboarding wizard (src/app/onboarding).
// Typed against ../en/onboarding.ts, so a missing or extra key is a compile error.
export const onboarding: Messages<typeof en> = {
    header: {
        skip: 'Lewati penyiapan',
    },
    progress: {
        step: 'Langkah {current} dari {total}',
        complete: '{percent}% selesai',
    },
    welcome: {
        title: 'Selamat datang di Relay',
        subtitle: 'Siapkan AI yang membalas pelanggan Anda di WhatsApp. Hanya butuh sekitar 5 menit, tanpa perlu menulis kode dan tanpa istilah rumit.',
        buildTitle: 'Buat AI Anda',
        buildText: 'Chat dengan kami, atau pilih peran.',
        connectTitle: 'Hubungkan WhatsApp',
        connectText: 'Pindai QR, sama seperti WhatsApp Web.',
        testTitle: 'Uji langsung',
        testText: 'Lihat balasan sungguhan dalam hitungan detik.',
        start: 'Mulai',
    },
    method: {
        title: 'Pilih cara membuat AI Anda',
        subtitle: 'Chat dengan asisten kami, atau pilih peran siap pakai lalu isi formulir singkat.',
        languageLabel: 'AI Anda membalas dalam bahasa apa?',
        languages: {
            indonesian: 'Bahasa Indonesia',
            english: 'Bahasa Inggris',
            auto: 'Otomatis (ikuti bahasa pelanggan)',
        },
        chatTitle: 'Buat dengan AI',
        recommended: 'Disarankan',
        chatText: 'Jawab beberapa pertanyaan lewat chat, lalu kami siapkan semuanya untuk Anda.',
        templateTitle: 'Pilih template',
        templateText: 'Pilih peran (layanan pelanggan, penjualan, resepsionis), lalu isi formulir singkat.',
    },
    builder: {
        title: 'Buat dengan AI',
        subtitle: 'Jawab dengan bahasa sehari-hari. Saya akan menyusun AI Anda dari jawaban tersebut.',
        greeting:
            'Halo! Saya bisa membantu Anda membuat agen AI apa pun: layanan pelanggan, penjualan, pemesanan, bot FAQ, asisten pribadi, atau apa saja yang Anda bayangkan. Ceritakan dengan kata-kata Anda sendiri apa saja yang perlu dilakukan agen ini. Anda juga bisa melampirkan dokumen atau gambar untuk menambah pengetahuan bisnis agen.',
        attachedNote: '[File terlampir: {names}]',
        creating: 'Membuat agen Anda…',
        reading: 'Membaca dokumen Anda…',
        thinking: 'Sedang berpikir…',
        defaultAgentName: 'Asisten Saya',
        captionPlaceholder: 'Keterangan: kapan agen perlu mengirim gambar ini?',
        createFromDraft: 'Buat agen dari draf ini',
        attachTitle: 'Lampirkan dokumen atau gambar',
        inputPlaceholder: 'Jelaskan yang Anda inginkan, atau ajukan pertanyaan…',
        hint: 'Lanjutkan obrolan untuk menyempurnakan agen Anda, lalu klik <b>Buat agen</b> jika sudah sesuai. Jangan pernah membagikan kata sandi atau kunci API di sini. File yang Anda lampirkan akan ditambahkan ke agen setelah agen dibuat.',
        hintIntegrations:
            'Lanjutkan obrolan untuk menyempurnakan agen Anda, lalu klik <b>Buat agen</b> jika sudah sesuai. Jangan pernah membagikan kata sandi atau kunci API di sini, karena Anda akan menghubungkannya dengan aman nanti. File yang Anda lampirkan akan ditambahkan ke agen setelah agen dibuat.',
    },
    picker: {
        title: 'AI Anda untuk apa?',
        subtitle: 'Pilih peran yang paling sesuai. Anda selalu bisa mengubahnya nanti.',
    },
    questions: {
        title: 'Ceritakan sedikit tentang {role} Anda',
        subtitle: 'Cukup pakai bahasa sehari-hari. AI memakai jawaban ini agar bisa berbicara seperti Anda.',
        submit: 'Buat AI saya',
        roles: {
            support: 'layanan pelanggan',
            sales: 'asisten penjualan',
            receptionist: 'resepsionis',
            custom: 'agen AI',
        },
    },
    connect: {
        defaultChannelName: 'WhatsApp Saya',
        connected: 'WhatsApp terhubung',
        connectedWithPhone: 'WhatsApp terhubung ({phone})',
        syncing: 'Memuat percakapan lama Anda di latar belakang. Ini bisa memakan waktu beberapa menit.',
        testTitle: 'Uji dulu (disarankan)',
        testText:
            'Masukkan nomor yang bisa Anda pakai untuk mengirim pesan <strong>dari ponsel lain</strong>. AI Anda hanya akan membalas nomor ini sampai Anda mengaktifkannya, jadi aman untuk dicoba. Atau lewati dan langsung aktifkan.',
        phonePlaceholder: 'mis. 6281234567890',
        fallbackLabel: 'Nomor cadangan',
        fallbackHelp: 'Jika AI tidak bisa membantu, atau pelanggan ingin berbicara dengan tim Anda, percakapan dialihkan ke nomor ini. Wajib diisi.',
        continueToTest: 'Lanjut ke uji coba',
        goLiveNow: 'Lewati uji coba, aktifkan sekarang',
        title: 'Hubungkan WhatsApp Anda',
        intro: 'Kami akan menampilkan kode QR. Pindai dari <b>WhatsApp → Setelan → Perangkat tertaut</b> di ponsel yang ingin Anda gunakan.',
        safeTitle: 'Tenang, kami tidak akan mengirim spam ke kontak Anda',
        safeText:
            'Setelah terhubung, AI Anda mulai dalam <strong>mode uji</strong>. AI hanya membalas nomor yang Anda pilih, jadi Anda bisa mencobanya dengan aman. Aktifkan saat Anda siap.',
        showQr: 'Tampilkan kode QR',
        scanTitle: 'Pindai dengan WhatsApp',
        scanSteps: 'Buka WhatsApp → Setelan → Perangkat tertaut → Tautkan perangkat',
        qrAlt: 'Kode QR',
        waiting: 'Menunggu Anda memindai...',
    },
    test: {
        title: 'Coba sekarang',
        instructions:
            'Dari <b>+{from}</b>, kirim pesan WhatsApp ke nomor bisnis Anda. AI Anda biasanya membalas dalam beberapa detik.',
        instructionsWithPhone:
            'Dari <b>+{from}</b>, kirim pesan WhatsApp ke <b>+{to}</b>. AI Anda biasanya membalas dalam beberapa detik.',
        waitingTitle: 'Menunggu pesan uji Anda...',
        waitingText: 'Buka WhatsApp di ponsel uji dan kirim pesan apa saja.',
        success: 'Berhasil!',
        successText: 'AI sudah menerima pesan Anda dan sedang menyiapkan balasan.',
        continue: 'Sudah sesuai, lanjutkan',
        skip: 'Lewati uji coba',
    },
    done: {
        title: 'Semua sudah siap!',
        text: 'AI Anda sudah siap. Saat ini AI masih dalam <strong>mode uji</strong> dan hanya membalas nomor yang Anda pakai untuk menguji. Aktifkan kapan pun Anda siap melayani pelanggan sungguhan.',
        warningTitle: 'Jika diaktifkan, AI membalas semua orang',
        warningText:
            'Setelah aktif, AI membalas setiap pesan baru, termasuk pesan dari teman dan grup. Anda bisa mengecualikan kontak tertentu dari pengaturan Kotak Masuk.',
        stayInTest: 'Tetap di mode uji',
        goLive: 'Aktifkan',
    },
    confirm: {
        goLiveNowTitle: 'Aktifkan sekarang?',
        goLiveNowMessage:
            'AI Anda akan langsung membalas SEMUA pesan masuk di nomor WhatsApp ini. Anda bisa beralih ke mode uji nanti dari pengaturan channel.',
        goLiveTitle: 'Aktifkan AI?',
        goLiveMessage:
            'AI Anda akan mulai membalas SEMUA pesan masuk di nomor WhatsApp ini. Anda bisa kembali ke mode uji kapan saja dari pengaturan channel.',
        goLive: 'Aktifkan',
    },
    toast: {
        agentCreated: 'Agen berhasil dibuat.',
        uploadFailed: 'Gagal mengunggah {name}',
        pickTemplate: 'Pilih salah satu untuk melanjutkan.',
        live: 'AI Anda sudah aktif!',
        stayingInTest: 'Tetap di mode uji. Anda bisa mengaktifkannya nanti dari pengaturan channel.',
    },
    errors: {
        createAgent: 'Gagal membuat agen. Silakan coba lagi.',
        qr: 'Kode QR belum bisa dimuat. Coba lagi dalam beberapa saat.',
        channelNotFound: 'Channel belum ditemukan. Tunggu sebentar, lalu coba lagi.',
        saveChannel: 'Gagal menyimpan pengaturan channel. Coba lagi.',
        fallbackRequired: 'Isi nomor cadangan terlebih dahulu. AI perlu nomor tim untuk mengalihkan percakapan.',
        invalidTestNumber: 'Masukkan nomor WhatsApp yang valid beserta kode negara, mis. 6281234567890.',
        goLive: 'Gagal mengaktifkan. Anda bisa mengatur mode uji nanti.',
        assistant: 'Asisten penyiapan tidak dapat dihubungi. Silakan coba lagi.',
    },
};

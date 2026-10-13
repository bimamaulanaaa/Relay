import type { Messages } from '@/lib/i18n/types';
import type { home as en } from '../en/home';

// Typed against ../en/home.ts, so a missing or extra key is a compile error.
export const home: Messages<typeof en> = {
    nav: {
        label: 'Menu utama',
        howItWorks: 'Cara kerja',
        pricing: 'Harga',
        signIn: 'Masuk',
    },
    hero: {
        title: 'Agen AI yang membalas WhatsApp bisnis Anda',
        body: 'Relay membalas pelanggan di WhatsApp berdasarkan katalog, harga, dan aturan toko yang Anda berikan. Kalau pelanggan perlu dilayani orang, percakapan diteruskan ke tim Anda, yang membalas dari Kotak Masuk Relay.',
        signUp: 'Daftar gratis',
        note: 'Gratis untuk 1 nomor dan 100 percakapan per bulan. Tanpa kartu kredit.',
    },
    demo: {
        inbox: 'Kotak Masuk',
        today: 'Hari ini',
        yesterday: 'Kemarin',
        team: 'Tim',
        handledByTeam: 'Ditangani tim',
        unread: '{count} belum dibaca',
        composer: 'Tulis balasan…',
        previews: {
            siti: 'Ongkir ke Bandung untuk 2 kemeja berapa, Kak?',
            dewi: 'Baik, Kak. Saya transfer sekarang, ya.',
            andi: 'Bisa, Kak. Pembayaran lewat transfer bank atau QRIS.',
            agus: 'Terima kasih, paketnya sudah sampai.',
            maya: 'Kemeja motif kawung ada ukuran XL?',
            rizky: 'Alamat tokonya di mana, Kak?',
            fitri: 'Kalau beli 3 kemeja ada potongan harga?',
        },
        messages: {
            question: 'Kak, kemeja batik parang ukuran L masih ada? Harganya berapa?',
            answer: 'Masih ada, Kak. Kemeja batik tulis motif parang ukuran L harganya {price}, dan bisa dikirim ke seluruh Indonesia.',
            orderStatus: 'Kemarin saya sudah pesan satu. Sudah dikirim belum, ya?',
            reply: 'Halo Kak Budi, pesanannya sudah dikirim tadi pagi. Nomor resinya kami kirim sebentar lagi, ya.',
        },
        handoff: 'Dialihkan ke tim. Pemberitahuan dikirim ke nomor cadangan.',
        caption: 'Contoh tampilan Kotak Masuk Relay; nama dan pesannya hanya ilustrasi. Pelanggan menerima semua balasan dari nomor WhatsApp bisnis Anda sendiri.',
    },
    steps: {
        heading: 'Cara kerja Relay',
        step: 'Langkah {n}',
        items: {
            connect: {
                title: 'Hubungkan WhatsApp',
                body: 'Pindai kode QR dari menu Perangkat tertaut di WhatsApp. Nomor tersebut tetap bisa dipakai di ponsel Anda seperti biasa.',
            },
            knowledge: {
                title: 'Tambahkan pengetahuan bisnis',
                body: 'Unggah katalog, daftar harga, atau aturan toko (PDF, Word, atau PowerPoint), tambahkan halaman dari situs web Anda, lalu tulis instruksi untuk agen.',
            },
            replies: {
                title: 'AI membalas',
                body: 'Nomor baru dimulai dalam mode uji, jadi AI hanya membalas nomor yang Anda izinkan. Setelah balasannya sesuai, matikan mode uji agar AI membalas semua pelanggan.',
            },
            team: {
                title: 'Tim Anda mengambil alih',
                body: 'Kalau pertanyaannya di luar pengetahuan bisnis Anda, soal pesanan, atau pelanggan minta dilayani orang, AI berhenti membalas dan Relay mengabari nomor cadangan tim Anda.',
            },
        },
    },
    features: {
        heading: 'Yang Anda dapatkan di Relay',
        intro: 'Anda yang menentukan apa yang diketahui AI dan kapan AI mulai membalas, lalu memantau hasilnya.',
        knowledge: {
            title: 'Agen AI yang mengenal bisnis Anda',
            body: 'Tulis instruksi: siapa agen ini, gaya bicaranya, dan hal apa yang harus dialihkan ke tim Anda. Lalu tambahkan katalog, daftar harga, atau aturan toko. AI membacanya setiap kali membalas pelanggan.',
            points: {
                files: 'File PDF, Word, PowerPoint, atau teks',
                website: 'Halaman dari situs web Anda',
                images: 'Foto produk yang bisa dikirim agen ke pelanggan',
            },
            mock: {
                description: 'Menjawab pertanyaan soal stok, ongkir, dan pembayaran',
                instructionsLabel: 'Instruksi',
                instructions: 'Anda adalah admin WhatsApp Toko Sinar Jaya. Jawab dengan sopan dan singkat. Alihkan ke tim kalau pelanggan menanyakan pesanan yang sudah dibuat atau minta dilayani orang.',
                documentsLabel: 'Dokumen',
                documentsHelp: 'AI menjawab berdasarkan isi dokumen ini.',
                docs: {
                    catalogue: 'Katalog batik 2026',
                    prices: 'Daftar harga dan ongkir',
                    faq: 'Halaman FAQ toko',
                },
                types: {
                    pdf: 'PDF',
                    word: 'Word',
                    web: 'Halaman web',
                },
                ready: 'Siap',
            },
            caption: 'Contoh instruksi dan dokumen sebuah agen.',
        },
        testMode: {
            title: 'Anda yang menentukan kapan AI mulai membalas',
            body: 'Nomor baru dimulai dalam mode uji: AI hanya membalas nomor uji yang Anda tambahkan, misalnya nomor Anda sendiri. Setelah balasannya sesuai, matikan mode uji agar AI membalas semua pelanggan.',
            points: {
                anytime: 'Mode uji bisa dinyalakan lagi kapan saja',
                fallback: 'Saat AI mengalihkan percakapan, Relay mengirim pemberitahuan WhatsApp ke nomor cadangan tim Anda',
            },
            mock: {
                replies: 'Yang membalas',
                testMode: 'Mode uji',
                on: 'Nyala',
                testModeHint: 'AI hanya membalas nomor uji berikut:',
                fallbackLabel: 'Nomor cadangan',
            },
            caption: 'Contoh pengaturan sebuah nomor yang terhubung.',
        },
        dashboard: {
            title: 'Pantau kerja AI di Dasbor',
            body: 'Dasbor menunjukkan berapa percakapan yang diselesaikan AI sendiri, seberapa sering AI mengalihkan percakapan ke tim dan apa alasannya, serta seberapa cepat AI membalas.',
            points: {
                reasons: 'Alasan pengalihan yang paling sering',
                replyTime: 'Waktu balas AI',
                devices: 'Status tiap nomor WhatsApp',
            },
            mock: {
                title: 'Tingkat penanganan AI',
                description: 'Percakapan yang berisi pesan pelanggan, 7 hari terakhir.',
                caption: '{handled} dari {total} percakapan diselesaikan AI tanpa dialihkan ke tim',
                handled: 'Diselesaikan AI',
                escalated: 'Dialihkan ke tim',
                total: 'Total percakapan',
                reasonsTitle: 'Alasan paling sering',
                reasons: {
                    outsideKnowledge: 'Pertanyaan di luar pengetahuan bisnis',
                    couldNotAnswer: 'Agen tidak bisa menjawab',
                },
            },
            caption: 'Contoh tampilan Dasbor. Angkanya hanya ilustrasi; hasil Anda bergantung pada dokumen dan instruksi yang Anda berikan.',
        },
    },
    useCases: {
        heading: 'Untuk usaha yang melayani pelanggan lewat WhatsApp',
        intro: 'Beberapa contoh pertanyaan pelanggan, dan dari mana AI menemukan jawabannya.',
        customer: 'Pelanggan',
        items: {
            shop: {
                title: 'Toko online',
                question: 'Sepatu hitam ukuran 42 masih ada, Kak?',
                body: 'AI menjawab soal stok, ukuran, harga, dan ongkir dari katalog Anda. Pertanyaan soal pesanan yang sudah dibuat diteruskan ke tim.',
            },
            catering: {
                title: 'Katering',
                question: 'Bisa pesan nasi kotak untuk 50 orang hari Sabtu, Bu?',
                body: 'AI menjawab soal menu, harga paket, dan minimal pesanan dari daftar menu Anda. Lewat instruksi, pesanan untuk tanggal tertentu bisa dialihkan ke tim.',
            },
            salon: {
                title: 'Salon',
                question: 'Hari Minggu buka, Kak? Creambath berapa?',
                body: 'AI menjawab soal perawatan, harga, dan jam buka dari daftar harga Anda. Lewat instruksi, permintaan jadwal bisa dialihkan ke tim.',
            },
            workshop: {
                title: 'Bengkel motor dan mobil',
                question: 'Ganti oli motor matic berapa, Mas?',
                body: 'AI menjawab soal harga servis, suku cadang, dan jam buka dari daftar harga Anda. Lewat instruksi, keluhan yang perlu dicek montir bisa dialihkan ke tim.',
            },
        },
    },
    pricing: {
        heading: 'Harga',
        intro: 'Mulai dengan paket gratis. Paket berbayar berlaku 30 hari sejak pembayaran lewat iPaymu dan tidak diperpanjang otomatis. Setelah masa berlakunya habis, ruang kerja Anda kembali ke paket Starter.',
        free: 'Gratis',
        signUp: 'Daftar gratis',
        choose: 'Pilih {plan}',
        plans: {
            starter: { tagline: 'Coba Relay dengan satu nomor WhatsApp.' },
            pro: { tagline: 'Untuk usaha kecil dengan 1 sampai 3 nomor.' },
            business: { tagline: 'Untuk usaha dengan banyak nomor atau cabang.' },
        },
        limits: {
            numbers: '{shown} nomor WhatsApp',
            agents: '{shown} agen AI',
            conversations: '{shown} percakapan per bulan',
            routing: 'Pembagian ke agen',
            unlimitedNumbers: 'Nomor WhatsApp tanpa batas',
            unlimitedAgents: 'Agen AI tanpa batas',
            unlimitedConversations: 'Percakapan tanpa batas',
            everythingInPro: 'Semua fitur paket Pro',
        },
    },
    cta: {
        heading: 'Coba dulu di mode uji',
        body: 'Daftar gratis, hubungkan nomor WhatsApp Anda dengan kode QR, lalu kirim pesan dari nomor uji untuk melihat cara AI membalas. AI mulai membalas semua pelanggan setelah Anda mematikan mode uji.',
        signUp: 'Daftar gratis',
        help: 'Ada pertanyaan? Baca <faq>FAQ</faq> atau <contact>hubungi kami</contact>.',
    },
    footer: {
        tagline: 'Agen AI untuk WhatsApp bisnis Anda',
        label: 'Informasi',
    },
};

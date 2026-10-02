import type { Messages } from '@/lib/i18n/types';
import type { home as en } from '../en/home';

// Typed against ../en/home.ts, so a missing or extra key is a compile error.
export const home: Messages<typeof en> = {
    nav: {
        logoAlt: 'Logo Relay',
        pricing: 'Harga',
        signIn: 'Masuk',
        // Shorter than "Mulai sekarang" so the mobile header still fits next to the language and theme buttons.
        getStarted: 'Daftar',
    },
    hero: {
        badge: 'Layanan pelanggan WhatsApp dengan AI',
        title: '<line>Setiap pelanggan,</line><em>dibalas</em> dalam hitungan detik.',
        body: 'Relay adalah CRM WhatsApp dengan agen AI yang otomatis membalas pelanggan berdasarkan pengetahuan bisnis Anda sendiri, lalu mengalihkan percakapan ke tim Anda saat pelanggan perlu dilayani orang.',
        startFree: 'Mulai gratis',
        signIn: 'Masuk ke ruang kerja',
        note: 'Paket Starter gratis · tanpa perlu kartu kredit.',
    },
    chat: {
        online: 'online',
        now: 'baru saja',
        replied: 'dibalas otomatis · {seconds} detik',
    },
    features: {
        heading: 'Yang bisa dilakukan Relay',
        items: {
            answers: {
                title: 'Dibalas dalam hitungan detik',
                body: 'Agen AI membalas setiap pesan WhatsApp begitu pesan masuk, dengan gaya bicara bisnis Anda, siang maupun malam.',
            },
            grounded: {
                title: 'Berdasarkan fakta bisnis Anda',
                body: 'Unggah katalog, daftar harga, dan FAQ Anda. Relay menjawab sesuai pengetahuan bisnis Anda, bukan mengarang sendiri.',
            },
            handoff: {
                title: 'Ditangani tim saat perlu',
                body: 'Pertanyaan rutin dijawab otomatis. Begitu pelanggan perlu dilayani orang sungguhan, percakapan langsung beralih ke tim Anda.',
            },
            inbox: {
                title: 'Satu Kotak Masuk bersama',
                body: 'Seluruh tim Anda melayani semua percakapan pelanggan dari satu Kotak Masuk WhatsApp yang selalu terkini.',
            },
        },
    },
    steps: {
        heading: 'Aktif dalam tiga langkah.',
        items: {
            connect: {
                title: 'Hubungkan WhatsApp',
                body: 'Pindai satu kode QR untuk menghubungkan nomor bisnis Anda.',
            },
            train: {
                title: 'Latih agen Anda',
                body: 'Tambahkan pengetahuan bisnis dan atur gaya bicaranya, tanpa perlu menulis kode.',
            },
            live: {
                title: 'Aktifkan',
                body: 'Relay mulai membalas secara otomatis. Kendali tetap di tangan Anda.',
            },
        },
    },
    pricing: {
        heading: 'Harga yang sederhana.',
        intro: 'Mulai gratis, lalu tingkatkan paket seiring bisnis Anda tumbuh. Harga dalam rupiah, ditagih bulanan. Bisa dibatalkan kapan saja.',
        mostPopular: 'Paling populer',
        startFree: 'Mulai gratis',
        choose: 'Pilih {plan}',
        plans: {
            starter: { tagline: 'Coba Relay dengan WhatsApp pribadi Anda.' },
            // Shorter than "… nomor WhatsApp", which runs to three lines in the narrow md-width cards.
            pro: { tagline: 'Untuk usaha kecil dengan 1–3 nomor.' },
            business: { tagline: 'Untuk tim dan usaha dengan banyak cabang.' },
        },
        limits: {
            numbers: '{shown} nomor WhatsApp',
            agents: '{shown} agen AI',
            conversations: '{shown} percakapan/bulan',
            integrations: 'Integrasi alat (segera hadir)',
            unlimitedNumbers: 'Nomor WhatsApp tanpa batas',
            unlimitedAgents: 'Agen AI tanpa batas',
            unlimitedConversations: 'Percakapan tanpa batas',
            everythingInPro: 'Semua fitur paket Pro',
        },
    },
    cta: {
        title: 'Biarkan AI yang membalas.',
        body: 'Siapkan agen Anda dan hubungkan WhatsApp hanya dalam beberapa menit.',
        button: 'Buat ruang kerja Anda',
    },
    footer: {
        tagline: 'Layanan pelanggan dengan AI',
        privacy: 'Privasi',
        terms: 'Syarat dan ketentuan',
        refund: 'Pengembalian dana',
        faq: 'FAQ',
        contact: 'Hubungi kami',
    },
};

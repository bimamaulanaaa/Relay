import type { Messages } from '@/lib/i18n/types';
import type { home as en } from '../en/home';

// Typed against ../en/home.ts, so a missing or extra key is a compile error.
export const home: Messages<typeof en> = {
    nav: {
        label: 'Menu utama',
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
        today: 'Hari ini',
        team: 'Tim',
        messages: {
            question: 'Kak, kemeja batik parang ukuran L masih ada? Harganya berapa?',
            answer: 'Masih ada, Kak. Kemeja batik tulis motif parang ukuran L harganya {price}, dan bisa dikirim ke seluruh Indonesia.',
            orderStatus: 'Kemarin saya sudah pesan satu. Sudah dikirim belum, ya?',
            reply: 'Halo Kak Budi, pesanannya sudah dikirim tadi pagi. Nomor resinya kami kirim sebentar lagi, ya.',
        },
        handoff: 'Dialihkan ke tim. Pemberitahuan dikirim ke nomor cadangan.',
        caption: 'Contoh percakapan di Kotak Masuk Relay. Pelanggan menerima semua balasan dari nomor WhatsApp bisnis Anda sendiri.',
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
    trust: {
        heading: 'Sebelum Anda menghubungkan nomor',
        intro: 'Yang perlu Anda ketahui tentang koneksi WhatsApp, data Anda, dan jawaban AI.',
        whatsapp: {
            title: 'Relay memakai koneksi WhatsApp tidak resmi',
            body: 'Relay menautkan nomor Anda seperti WhatsApp Web, bukan lewat WhatsApp Business API resmi. Cara ini bisa melanggar ketentuan WhatsApp, dan WhatsApp bisa membatasi atau memblokir nomor tersebut. Risikonya Anda tanggung sendiri, jadi pertimbangkan dulu sebelum menghubungkan nomor utama bisnis Anda. Rinciannya ada di <terms>Syarat dan ketentuan</terms>.',
        },
        data: {
            title: 'Data Anda',
            body: 'Relay menyimpan pesan, nama kontak, dan nomor telepon dari nomor WhatsApp yang Anda hubungkan, serta dokumen yang Anda unggah, untuk menampilkan percakapan dan menulis balasan. Untuk menulis balasan, isi tersebut diproses oleh penyedia AI yang tercantum di <privacy>Kebijakan privasi</privacy> kami. Kami tidak menjual data Anda. Menghapus ruang kerja di Pengaturan ikut menghapus data ini; salinan cadangan terhapus setelah jangka waktu terbatas.',
        },
        ai: {
            title: 'Jawaban AI bisa keliru',
            body: 'AI menjawab dari pengetahuan bisnis yang Anda berikan, tetapi tetap bisa salah. Periksa balasannya di mode uji lebih dulu, dan jaga agar dokumen Anda selalu terbaru.',
        },
        contact: {
            title: 'Kontak kami',
            body: 'Alamat usaha: {address}. Telepon dan WhatsApp: <wa>{phone}</wa>. Semua kontak ada di halaman <contact>Hubungi kami</contact>.',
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
    footer: {
        tagline: 'Agen AI untuk WhatsApp bisnis Anda',
        label: 'Informasi',
    },
};

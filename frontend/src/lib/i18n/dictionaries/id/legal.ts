import type { Messages } from '@/lib/i18n/types';
import type { legal as en } from '../en/legal';

// Typed against ../en/legal.ts, so a missing or extra key is a compile error.
// Legal text is a faithful translation of the English: defined terms
// ("Layanan", "Ketentuan", "Kebijakan Privasi") stay capitalised as in the
// source, and no obligation is added, dropped or softened. The FAQ is not a
// legal document, so its links name the pages in lower case, mid-sentence.
export const legal: Messages<typeof en> = {
    footer: {
        label: 'Informasi',
    },
    privacy: {
        meta: {
            title: 'Kebijakan privasi · Relay',
            description: 'Cara Relay mengumpulkan, menggunakan, dan melindungi data Anda.',
        },
        title: 'Kebijakan privasi',
        intro: 'Kebijakan Privasi ini menjelaskan cara {company} (“Relay” atau “kami”) mengumpulkan, menggunakan, membagikan, dan melindungi informasi ketika Anda menggunakan aplikasi Relay dan layanan terkait (“Layanan”). Relay adalah CRM WhatsApp yang menggunakan AI untuk membantu bisnis membalas pelanggan mereka.',
        introWithoutOperator: 'Kebijakan Privasi ini menjelaskan cara Relay (“kami”) mengumpulkan, menggunakan, membagikan, dan melindungi informasi ketika Anda menggunakan aplikasi Relay dan layanan terkait (“Layanan”). Relay adalah CRM WhatsApp yang menggunakan AI untuk membantu bisnis membalas pelanggan mereka.',
        collect: {
            heading: 'Informasi yang kami kumpulkan',
            account: '<strong>Informasi akun.</strong> Nama dan alamat email Anda, yang diberikan melalui Firebase Authentication ketika Anda mendaftar atau masuk dengan Google.',
            workspace: '<strong>Data ruang kerja & penagihan.</strong> Pengaturan ruang kerja, paket langganan, dan status pembayaran Anda. Pembayaran diproses oleh penyedia pembayaran kami (iPaymu); kami tidak menyimpan data kartu atau rekening bank Anda.',
            whatsapp: '<strong>Data percakapan WhatsApp.</strong> Ketika Anda menghubungkan nomor WhatsApp, kami memproses pesan, nama kontak, dan nomor telepon yang dikirim dan diterima melalui nomor tersebut agar Layanan dapat menampilkan percakapan dan membuat balasan AI.',
            knowledge: '<strong>Konten pengetahuan bisnis.</strong> Dokumen dan teks yang Anda unggah untuk melatih agen AI Anda.',
            google: '<strong>Data Google Workspace (opsional).</strong> Jika Anda menghubungkan integrasi Google (Gmail, Sheets, Docs, Drive), kami hanya mengakses data yang termasuk dalam cakupan akses (scope) yang Anda setujui, dan hanya untuk menjalankan tindakan yang diminta oleh Anda atau agen AI Anda.',
            usage: '<strong>Data penggunaan & teknis.</strong> Data log seperti stempel waktu, alamat IP, dan diagnostik kesalahan yang diperlukan untuk mengoperasikan dan mengamankan Layanan.',
        },
        use: {
            heading: 'Cara kami menggunakan informasi',
            provide: 'Untuk menyediakan, mengoperasikan, dan memelihara Layanan, termasuk membuat balasan AI dan mengarahkan percakapan.',
            authenticate: 'Untuk memverifikasi identitas Anda saat masuk dan mengamankan ruang kerja Anda.',
            subscriptions: 'Untuk memproses langganan dan memberlakukan batas paket.',
            communicate: 'Untuk berkomunikasi dengan Anda mengenai akun Anda dan perubahan penting.',
            abuse: 'Untuk mendeteksi, mencegah, dan menangani penyalahgunaan, insiden keamanan, dan masalah teknis.',
        },
        googleData: {
            heading: 'Data pengguna Google',
            body: 'Penggunaan dan pengalihan informasi yang diterima Relay dari Google API mematuhi <policy>Kebijakan Data Pengguna Layanan Google API</policy> (Google API Services User Data Policy), termasuk persyaratan Penggunaan Terbatas (Limited Use). Kami hanya meminta cakupan akses (scope) yang diperlukan untuk fitur yang Anda aktifkan, kami tidak menggunakan data Google Workspace untuk iklan, dan kami tidak menjual atau mengalihkannya kepada pihak ketiga kecuali sejauh diperlukan untuk menyediakan Layanan, untuk mematuhi hukum, atau dengan persetujuan Anda. Anda dapat mencabut akses Relay kapan saja melalui <permissions>izin Akun Google</permissions> Anda.',
        },
        sharing: {
            heading: 'Subprosesor & pembagian data',
            intro: 'Kami membagikan data kepada penyedia layanan yang memprosesnya atas nama kami, berdasarkan kontrak, semata-mata untuk menjalankan Layanan:',
            firebase: '<strong>Google Firebase</strong> — autentikasi.',
            openai: '<strong>OpenRouter / OpenAI</strong> — membuat balasan AI dan embedding dari konten percakapan dan pengetahuan bisnis Anda.',
            llamacloud: '<strong>LlamaCloud</strong> — mengurai dokumen yang Anda unggah.',
            ipaymu: '<strong>iPaymu</strong> — pemrosesan pembayaran.',
            aws: '<strong>Amazon Web Services</strong> — hosting dan penyimpanan cloud.',
            whatsapp: 'Koneksi WhatsApp menggunakan gateway WhatsApp tidak resmi; data pesan dengan sendirinya melewati sistem WhatsApp, yang tunduk pada kebijakan WhatsApp sendiri. Kami tidak menjual data pribadi Anda.',
        },
        retention: {
            heading: 'Penyimpanan & penghapusan data',
            body: 'Kami menyimpan data Anda selama ruang kerja Anda aktif. Jika Anda menghapus ruang kerja melalui Pengaturan, data ruang kerja Anda (termasuk percakapan dan konten pengetahuan bisnis) beserta data autentikasi akun Anda akan dihapus. Cadangan dan log dapat tetap tersimpan selama jangka waktu terbatas sebelum ditimpa.',
        },
        security: {
            heading: 'Keamanan',
            body: 'Kami menerapkan langkah-langkah keamanan sesuai standar industri untuk melindungi data Anda, termasuk enkripsi saat data dikirimkan dan enkripsi token OAuth yang disimpan. Tidak ada metode pengiriman atau penyimpanan data yang sepenuhnya aman, dan kami tidak dapat menjamin keamanan secara mutlak.',
        },
        rights: {
            heading: 'Hak Anda',
            body: 'Tergantung pada lokasi Anda, Anda mungkin memiliki hak untuk mengakses, memperbaiki, mengekspor, atau menghapus data pribadi Anda. Banyak dari hak tersebut dapat Anda gunakan langsung di aplikasi, atau dengan menghubungi kami.',
        },
        changes: {
            heading: 'Perubahan kebijakan ini',
            body: 'Kami dapat memperbarui Kebijakan Privasi ini dari waktu ke waktu. Perubahan material akan ditandai dengan tanggal “Terakhir diperbarui” di atas.',
        },
        contact: {
            heading: 'Hubungi kami',
            body: 'Ada pertanyaan tentang kebijakan ini atau data Anda? Hubungi kami di <mail>{email}</mail>. Layanan ini dioperasikan dari {jurisdiction}.',
        },
    },
    terms: {
        meta: {
            title: 'Syarat dan ketentuan · Relay',
            description: 'Ketentuan yang berlaku saat Anda menggunakan Relay.',
        },
        title: 'Syarat dan ketentuan',
        intro: 'Syarat dan Ketentuan Layanan ini (“Ketentuan”) mengatur akses dan penggunaan Anda atas aplikasi Relay dan layanan terkait (“Layanan”) yang disediakan oleh {company} (“Relay” atau “kami”). Dengan membuat ruang kerja atau menggunakan Layanan, Anda menyetujui Ketentuan ini.',
        introWithoutOperator: 'Syarat dan Ketentuan Layanan ini (“Ketentuan”) mengatur akses dan penggunaan Anda atas aplikasi Relay dan layanan terkait (“Layanan”) yang disediakan oleh Relay (“kami”). Dengan membuat ruang kerja atau menggunakan Layanan, Anda menyetujui Ketentuan ini.',
        service: {
            heading: 'Layanan',
            body: 'Relay adalah CRM WhatsApp yang menggunakan AI untuk membantu Anda membalas pelanggan, menghubungkan nomor WhatsApp, menyusun pengetahuan bisnis, dan secara opsional menghubungkan integrasi pihak ketiga. Fitur dan batasan bergantung pada paket langganan Anda.',
        },
        accounts: {
            heading: 'Akun',
            body: 'Anda wajib memberikan informasi yang akurat dan menjaga keamanan kredensial akun Anda. Anda bertanggung jawab atas seluruh aktivitas dalam ruang kerja Anda. Anda harus cakap secara hukum untuk menyetujui Ketentuan ini dan menggunakan Layanan sesuai dengan seluruh hukum yang berlaku.',
        },
        whatsapp: {
            heading: 'Koneksi WhatsApp',
            body: 'Relay terhubung ke WhatsApp melalui gateway multi-perangkat yang <strong>tidak resmi</strong>, bukan melalui WhatsApp Business API resmi. Penggunaan akses tidak resmi dapat melanggar ketentuan WhatsApp dan dapat mengakibatkan nomor Anda dibatasi frekuensi pengirimannya, diblokir, atau diblokir secara permanen. Anda menghubungkan nomor WhatsApp atas risiko Anda sendiri, dan Anda bertanggung jawab atas cara Anda mengirim pesan kepada kontak Anda, termasuk memperoleh setiap persetujuan yang diwajibkan oleh hukum.',
        },
        ai: {
            heading: 'Konten buatan AI',
            body: 'Balasan dibuat oleh model AI otomatis dan mungkin tidak akurat, tidak lengkap, atau tidak pantas. Anda bertanggung jawab untuk meninjau perilaku AI, mengatur pengalihan percakapan ke tim Anda apabila diperlukan, serta atas semua pesan yang dikirim dari ruang kerja Anda. Layanan disediakan sebagai alat bantu dan bukan merupakan nasihat profesional.',
        },
        acceptableUse: {
            heading: 'Penggunaan yang diperbolehkan',
            spam: 'Dilarang mengirim spam, pesan massal yang tidak diminta, atau konten yang melanggar hukum, berbahaya, atau bersifat penipuan.',
            harassment: 'Dilarang melakukan pelecehan, ujaran kebencian, atau mengirim pesan yang melanggar hak orang lain.',
            disruption: 'Dilarang berupaya mengganggu, merekayasa balik, atau memperoleh akses tanpa izin ke Layanan.',
            compliance: 'Wajib mematuhi kebijakan WhatsApp serta seluruh hukum yang berlaku mengenai pengiriman pesan dan privasi.',
        },
        payment: {
            heading: 'Langganan & pembayaran',
            body: 'Paket berbayar ditagihkan melalui penyedia pembayaran kami (iPaymu) secara berulang hingga dibatalkan. Batas paket (seperti jumlah nomor WhatsApp dan agen) diberlakukan oleh Layanan. Biaya tercantum di dalam aplikasi dan dapat berubah dengan pemberitahuan. Kecuali diwajibkan oleh hukum, pembayaran tidak dapat dikembalikan.',
        },
        termination: {
            heading: 'Pengakhiran',
            body: 'Anda dapat berhenti menggunakan Layanan dan menghapus ruang kerja Anda kapan saja. Kami dapat menangguhkan atau mengakhiri akses apabila Anda melanggar Ketentuan ini atau menimbulkan risiko atau masalah hukum bagi kami atau Layanan. Menghapus ruang kerja Anda akan menghapus data Anda sebagaimana dijelaskan dalam <privacy>Kebijakan Privasi</privacy>.',
        },
        disclaimers: {
            heading: 'Penafian',
            body: 'Layanan disediakan “sebagaimana adanya” dan “sebagaimana tersedia” tanpa jaminan apa pun, baik tersurat maupun tersirat, termasuk kesesuaian untuk tujuan tertentu dan tidak adanya pelanggaran hak pihak lain. Kami tidak menjamin bahwa Layanan akan bebas gangguan, bebas kesalahan, atau bahwa pesan akan selalu terkirim.',
        },
        liability: {
            heading: 'Batasan tanggung jawab',
            body: 'Sejauh maksimum yang diizinkan oleh hukum, Relay tidak bertanggung jawab atas kerugian tidak langsung, insidental, khusus, konsekuensial, atau yang bersifat hukuman (punitif), maupun atas kehilangan keuntungan, pendapatan, data, atau nama baik (goodwill), yang timbul dari atau berkaitan dengan penggunaan Layanan oleh Anda. Total tanggung jawab kami atas klaim apa pun tidak akan melebihi jumlah yang Anda bayarkan kepada kami dalam tiga bulan sebelum klaim tersebut.',
        },
        changes: {
            heading: 'Perubahan ketentuan ini',
            body: 'Kami dapat memperbarui Ketentuan ini dari waktu ke waktu. Perubahan material akan ditandai dengan tanggal “Terakhir diperbarui” di atas. Jika Anda tetap menggunakan Layanan setelah perubahan tersebut, Anda dianggap menyetujuinya.',
        },
        law: {
            heading: 'Hukum yang berlaku & kontak',
            body: 'Ketentuan ini diatur oleh hukum {jurisdiction}, tanpa memperhatikan kaidah pertentangan hukum (conflict of laws). Ada pertanyaan? Hubungi kami di <mail>{email}</mail>.',
        },
    },
    refund: {
        meta: {
            title: 'Kebijakan pengembalian dana · Relay',
            description: 'Cara kerja pengembalian dana dan pembatalan untuk langganan Relay.',
        },
        title: 'Kebijakan pengembalian dana',
        intro: 'Kebijakan Pengembalian Dana ini menjelaskan cara kerja penagihan, pembatalan, dan pengembalian dana untuk langganan berbayar Relay, yang dioperasikan oleh {company}. Kebijakan ini harus dibaca bersama dengan <terms>Syarat dan Ketentuan</terms> kami.',
        introWithoutOperator: 'Kebijakan Pengembalian Dana ini menjelaskan cara kerja penagihan, pembatalan, dan pengembalian dana untuk langganan berbayar Relay. Kebijakan ini harus dibaca bersama dengan <terms>Syarat dan Ketentuan</terms> kami.',
        billing: {
            heading: 'Langganan & penagihan',
            body: 'Relay menyediakan paket Starter gratis dan paket berbayar (Pro dan Business) yang ditagihkan secara berulang melalui penyedia pembayaran kami, iPaymu. Dengan berlangganan paket berbayar, Anda mengizinkan penagihan berulang hingga Anda membatalkannya.',
        },
        general: {
            heading: 'Kebijakan umum',
            nonRefundable: 'Biaya langganan berbayar <strong>pada umumnya tidak dapat dikembalikan</strong>, termasuk untuk periode penagihan yang tidak penuh dan waktu yang tidak terpakai.',
            cancel: 'Anda dapat membatalkan langganan kapan saja. Pembatalan menghentikan penagihan berikutnya; paket Anda tetap aktif hingga akhir periode penagihan yang sedang berjalan, setelah itu akun Anda kembali ke paket Starter gratis.',
            free: 'Paket Starter gratis tidak dikenakan biaya sehingga tidak ada pengembalian dana.',
        },
        eligible: {
            heading: 'Kapan kami memberikan pengembalian dana',
            intro: 'Kami akan mengembalikan pembayaran Anda, misalnya dalam kasus berikut:',
            duplicate: '<strong>Tagihan ganda atau tidak disengaja</strong> — Anda ditagih lebih dari satu kali untuk periode yang sama.',
            billingError: '<strong>Kesalahan penagihan</strong> — Anda ditagih dengan jumlah yang salah karena kekeliruan kami.',
            serviceFailure: '<strong>Gangguan layanan yang disebabkan oleh kami</strong> — fitur berbayar tidak tersedia dalam jangka waktu yang berkepanjangan karena kesalahan di pihak kami dan kami tidak dapat mengatasinya.',
            requiredByLaw: 'Setiap kasus ketika pengembalian dana <strong>diwajibkan oleh hukum yang berlaku</strong>, termasuk peraturan perlindungan konsumen Indonesia.',
            exclusions: 'Pengembalian dana tidak diberikan untuk masalah di luar kendali kami, termasuk pembatasan frekuensi pengiriman oleh WhatsApp, penangguhan atau pemblokiran nomor Anda (Relay menggunakan gateway WhatsApp tidak resmi — lihat <terms>Ketentuan</terms>), informasi keliru yang diberikan oleh agen AI Anda, atau keputusan Anda untuk berhenti menggunakan Layanan.',
        },
        request: {
            heading: 'Cara mengajukan pengembalian dana',
            body: 'Kirim email ke <mail>{email}</mail> dalam waktu {days} hari sejak tanggal penagihan, dari alamat email yang terdaftar pada akun Anda, dengan menyertakan nama ruang kerja Anda dan nomor referensi transaksi. Kami akan meninjau setiap permintaan, lalu memberi tahu Anda keputusan kami.',
        },
        processing: {
            heading: 'Pemrosesan',
            body: 'Jika pengembalian dana disetujui, dana akan dikirim ke metode pembayaran semula melalui iPaymu. Waktu hingga dana diterima bergantung pada bank atau saluran pembayaran Anda, biasanya beberapa hari kerja.',
        },
        changes: {
            heading: 'Perubahan',
            body: 'Kami dapat memperbarui kebijakan ini dari waktu ke waktu; tanggal “Terakhir diperbarui” di atas menunjukkan versi yang berlaku.',
        },
        contact: {
            heading: 'Hubungi kami',
            body: 'Ada pertanyaan tentang penagihan atau pengembalian dana? Hubungi <mail>{email}</mail>. Layanan ini dioperasikan dari {jurisdiction}.',
        },
    },
    faq: {
        meta: {
            title: 'FAQ · Relay',
            description: 'Pertanyaan yang sering diajukan tentang Relay — CRM WhatsApp dengan agen AI.',
        },
        title: 'Pertanyaan yang sering diajukan',
        intro: 'Jawaban singkat untuk pertanyaan yang paling sering kami terima. Masih ada kendala? Hubungi kami di <mail>{email}</mail>.',
        items: {
            whatIsRelay: {
                question: 'Apa itu Relay?',
                answer: 'Relay adalah CRM WhatsApp dengan agen AI. Relay membalas pelanggan Anda di WhatsApp secara otomatis berdasarkan pengetahuan bisnis Anda sendiri, dan mengalihkan percakapan ke tim Anda ketika perlu ditangani langsung oleh manusia.',
            },
            officialApi: {
                question: 'Apakah saya memerlukan WhatsApp Business API resmi?',
                answer: 'Tidak. Relay menautkan nomor WhatsApp biasa Anda sebagai perangkat tertaut, sama seperti WhatsApp Web, melalui koneksi tidak resmi. Anda cukup memindai kode QR. Perlu diketahui bahwa akses tidak resmi dapat menyebabkan nomor Anda dibatasi atau diblokir; Anda menghubungkannya atas risiko Anda sendiri (lihat <terms>syarat dan ketentuan</terms> kami).',
            },
            aiKnowledge: {
                question: 'Bagaimana AI tahu harus menjawab apa?',
                answer: 'Anda memberikan pengetahuan bisnis kepada agen Anda — dokumen, daftar harga, FAQ — dan mengatur gaya bicaranya. AI menjawab berdasarkan materi tersebut, sehingga balasannya bersumber dari informasi nyata bisnis Anda. AI tetap bisa keliru, jadi periksa balasannya sesekali.',
            },
            humanTakeover: {
                question: 'Bisakah saya mengambil alih percakapan dari AI?',
                answer: 'Bisa. AI menangani pesan rutin dan berhenti membalas saat pelanggan perlu dilayani orang. Relay mengirim pemberitahuan ke nomor cadangan Anda, lalu Anda membalas dari Kotak Masuk Relay.',
            },
            dataSafety: {
                question: 'Apakah data saya aman?',
                answer: 'Kami mengenkripsi data saat dikirimkan dan hanya membagikannya kepada penyedia layanan yang diperlukan untuk menjalankan Relay. Baca <privacy>kebijakan privasi</privacy> kami untuk penjelasan lengkapnya, termasuk cara menghapus ruang kerja dan data Anda.',
            },
            pricing: {
                question: 'Berapa biayanya?',
                answer: 'Tersedia paket Starter gratis (tanpa perlu kartu kredit), serta paket berbayar Pro dan Business dengan batas lebih tinggi dan pembagian percakapan ke beberapa agen. Integrasi segera hadir. Harga terbaru tercantum di <pricing>beranda</pricing> kami, dan Anda dapat meningkatkan paket dari dalam aplikasi.',
            },
            renewal: {
                question: 'Apakah paket berbayar diperpanjang otomatis?',
                answer: 'Tidak. Paket berbayar berlaku 30 hari sejak pembayaran dan tidak diperpanjang otomatis, jadi Anda tidak perlu membatalkan apa pun. Setelah masa berlakunya habis, ruang kerja Anda kembali ke paket Starter. Soal pengembalian dana, lihat <refund>kebijakan pengembalian dana</refund>.',
            },
            connectWhatsapp: {
                question: 'Bagaimana cara menghubungkan WhatsApp?',
                answer: 'Di aplikasi, buka menu Channel dan hubungkan WhatsApp, lalu pindai kode QR dengan ponsel Anda. Setelah QR dipindai, nomor Anda tetap terhubung, termasuk saat server kami dimulai ulang.',
            },
            languages: {
                question: 'Bahasa apa saja yang didukung?',
                answer: 'AI membalas dalam bahasa yang digunakan pelanggan Anda, dengan gaya bicara yang Anda atur — AI dapat berkomunikasi secara alami dalam Bahasa Indonesia, bahasa Inggris, dan bahasa lainnya.',
            },
            help: {
                question: 'Bagaimana cara mendapatkan bantuan?',
                answer: 'Kirim email ke <mail>{email}</mail> dan kami akan membalas Anda.',
            },
        },
    },
    contact: {
        meta: {
            title: 'Hubungi kami · Relay',
            description: 'Cara menghubungi Relay — email, telepon, dan alamat usaha.',
        },
        title: 'Hubungi kami',
        intro: 'Ada pertanyaan tentang Relay, akun Anda, atau penagihan? Hubungi kami melalui salah satu saluran di bawah ini dan kami akan membalas Anda.',
        email: {
            heading: 'Email',
        },
        phone: {
            heading: 'Telepon / WhatsApp',
            chat: 'Chat lewat WhatsApp',
        },
        address: {
            heading: 'Alamat usaha',
        },
    },
};

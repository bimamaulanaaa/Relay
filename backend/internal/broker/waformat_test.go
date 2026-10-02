package broker

import (
	"math/rand"
	"strings"
	"testing"
)

var waFormatCases = []struct {
	name string
	in   string
	want string
}{
	// Emphasis
	{"bold stars", "Harga **Rp 50.000** saja", "Harga *Rp 50.000* saja"},
	{"bold underscores", "Harga __Rp 50.000__ saja", "Harga *Rp 50.000* saja"},
	{"bold italic stars", "Ini ***penting*** ya", "Ini *_penting_* ya"},
	{"bold italic underscores", "Ini ___penting___ ya", "Ini *_penting_* ya"},
	{"strikethrough", "~~Rp 80.000~~ Rp 50.000", "~Rp 80.000~ Rp 50.000"},
	{"several bold runs", "**a** dan **b**", "*a* dan *b*"},
	{"adjacent underscore bold", "__a__ __b__", "*a* *b*"},
	{"bold with trailing colon", "**Alamat:** Jl. Merdeka 1", "*Alamat:* Jl. Merdeka 1"},
	{"italic inside bold", "**_halo_**", "*_halo_*"},
	{"adjacent star bold", "**a** **b** **c**", "*a* *b* *c*"},
	{"bold beside emoji", "🎉**Promo**🎉", "🎉*Promo*🎉"},
	{"arithmetic inside bold", "**Total: 2 * 3 = 6**", "*Total: 2 * 3 = 6*"},

	// Nesting: WhatsApp can hold _italic_ inside *bold* but not bold in bold
	{"star italic in bold", "**Harga *mulai* Rp 50.000**", "*Harga _mulai_ Rp 50.000*"},
	{"star italic in underscore bold", "__Harga *mulai*__", "*Harga _mulai_*"},
	{"shared closing stars", "**Promo *spesial***", "*Promo _spesial_*"},
	{"shared closing stars short", "**bold *italic***", "*bold _italic_*"},
	{"shared opening stars", "***Penting* untuk dicatat**", "*_Penting_ untuk dicatat*"},
	{"bold inside wa bold", "*Catatan: **wajib** bawa KTP*", "*Catatan: wajib bawa KTP*"},
	{"bold closing wa bold", "*Catatan: **wajib***", "*Catatan: wajib*"},
	{"bold opening wa bold", "***Promo** spesial*", "*Promo spesial*"},
	{"wa bold before nested span", "*a* *b **c** d*", "*a* *b c d*"},
	{"shared stars after bold", "**a** dan **b *c***", "*a* dan *b _c_*"},

	// Headings
	{"h1", "# Menu Kami", "*Menu Kami*"},
	{"h3", "### Menu Kami", "*Menu Kami*"},
	{"h6", "###### Menu Kami", "*Menu Kami*"},
	{"heading closing hashes", "## Menu Kami ##", "*Menu Kami*"},
	{"heading already bold", "## **Menu Kami**", "*Menu Kami*"},
	{"heading partly bold", "## Menu **terbaik** kami", "*Menu terbaik kami*"},
	{"heading single star bold", "## *Menu*", "*Menu*"},
	{"heading keeps italic", "## Menu _spesial_", "*Menu _spesial_*"},
	{"heading in message", "Halo!\n### Jam Buka\nSenin-Jumat", "Halo!\n*Jam Buka*\nSenin-Jumat"},
	{"empty heading dropped", "a\n##\nb", "a\n\nb"},
	{"hashtag is not a heading", "#PromoMerdeka diskon", "#PromoMerdeka diskon"},
	{"seven hashes is not a heading", "####### tujuh", "####### tujuh"},
	{"C# is not a closing sequence", "## Kursus C#", "*Kursus C#*"},
	{"heading with italic in bold", "## **Harga *mulai***", "*Harga _mulai_*"},
	{"heading with bold in wa bold", "## *Catatan **wajib***", "*Catatan wajib*"},
	{"heading keeps intraword stars", "## PIN 12*56 dan 98*21", "*PIN 12*56 dan 98*21*"},

	// Lists
	{"dash list", "- satu\n- dua", "• satu\n• dua"},
	{"star list", "* satu\n* dua", "• satu\n• dua"},
	{"plus list", "+ satu\n+ dua", "• satu\n• dua"},
	{"indented list", "- induk\n  - anak\n\t* cucu", "• induk\n  • anak\n\t• cucu"},
	{"list item with bold", "- **Nama:** Budi", "• *Nama:* Budi"},
	{"numbered list kept", "1. satu\n2. dua\n3) tiga", "1. satu\n2. dua\n3) tiga"},
	{"leading bold is not a list", "**Catatan:** bawa KTP", "*Catatan:* bawa KTP"},
	{"leading wa bold is not a list", "*Catatan:* bawa KTP", "*Catatan:* bawa KTP"},
	{"negative number is not a list", "-5 derajat", "-5 derajat"},
	{"signature dashes are not a list", "-- Admin", "-- Admin"},

	// Links and images
	{"link", "Lihat [katalog](https://toko.id/katalog)", "Lihat katalog (https://toko.id/katalog)"},
	{"link with title", `[katalog](https://toko.id/k "Katalog")`, "katalog (https://toko.id/k)"},
	{"link label equals url", "[https://toko.id/k](https://toko.id/k)", "https://toko.id/k"},
	{"link label is bare domain", "[toko.id](https://toko.id/)", "https://toko.id/"},
	{"link with bold label", "[**Pesan**](https://toko.id/p)", "*Pesan* (https://toko.id/p)"},
	{"link with parens in url", "[wiki](https://id.wikipedia.org/wiki/Batik_(kain))", "wiki (https://id.wikipedia.org/wiki/Batik_(kain))"},
	{"mailto link", "[Email kami](mailto:cs@toko.id)", "Email kami (cs@toko.id)"},
	{"mailto link label equals address", "[cs@toko.id](mailto:cs@toko.id)", "cs@toko.id"},
	{"image", "Foto: ![produk](https://toko.id/img/a_b.png)", "Foto: https://toko.id/img/a_b.png"},
	{"empty link label", "[](https://toko.id)", "https://toko.id"},

	// Horizontal rules
	{"dash rule", "a\n\n---\n\nb", "a\n\nb"},
	{"star rule", "a\n***\nb", "a\n\nb"},
	{"underscore rule", "a\n___\nb", "a\n\nb"},
	{"spaced rule", "a\n- - -\nb", "a\n\nb"},
	{"long rule", "a\n----------\nb", "a\n\nb"},
	{"rule at edges", "---\na\n---", "a"},
	{"two dashes are not a rule", "a\n--\nb", "a\n--\nb"},

	// Whitespace
	{"collapse blank lines", "a\n\n\n\nb", "a\n\nb"},
	{"whitespace-only lines are blank", "a\n  \n\t\n \nb", "a\n\nb"},
	{"single blank line kept", "a\n\nb", "a\n\nb"},
	{"trailing spaces trimmed", "a  \nb\t\nc \r", "a\nb\nc"},
	{"outer blank lines trimmed", "\n\nhalo\n\n", "halo"},

	// Code is never touched
	{"fenced code", "Contoh:\n```\n**x**\n# y\n- z   \n\n\n\n---\n```\nselesai", "Contoh:\n```\n**x**\n# y\n- z   \n\n\n\n---\n```\nselesai"},
	{"fenced code with language", "```json\n{\"a__b__\": \"[x](y)\"}\n```", "```json\n{\"a__b__\": \"[x](y)\"}\n```"},
	{"inline code", "ketik `**raw**` lalu **kirim**", "ketik `**raw**` lalu *kirim*"},
	{"inline mono", "ketik ```**STOP**``` untuk **berhenti**", "ketik ```**STOP**``` untuk *berhenti*"},
	{"link inside inline code", "`[a](https://b.id)`", "`[a](https://b.id)`"},

	// Things that must survive untouched
	{"wa bold", "*Promo* hari ini", "*Promo* hari ini"},
	{"wa italic", "_miring_ saja", "_miring_ saja"},
	{"wa strike", "~coret~", "~coret~"},
	{"multiplication", "2 * 3 = 6", "2 * 3 = 6"},
	{"price footnote", "Rp 5*", "Rp 5*"},
	{"price arithmetic", "Rp 50.000 * 2 = Rp 100.000", "Rp 50.000 * 2 = Rp 100.000"},
	{"spaced power", "5 ** 2 = 25", "5 ** 2 = 25"},
	{"unspaced powers", "5**2 dan 3**2", "5**2 dan 3**2"},
	{"unspaced powers with letters", "x**2 + y**2", "x**2 + y**2"},
	{"masked phone numbers", "Nomor 0812****7890 atau 0813****1234", "Nomor 0812****7890 atau 0813****1234"},
	{"masked account numbers", "Rekening BCA 1234****890 a.n. Budi, BRI 5678****123", "Rekening BCA 1234****890 a.n. Budi, BRI 5678****123"},
	{"masked numbers with dashes", "HP: 0812-****-7890 dan 0813-****-1234", "HP: 0812-****-7890 dan 0813-****-1234"},
	{"masked emails", "Email b***i@gmail.com dan s***a@gmail.com", "Email b***i@gmail.com dan s***a@gmail.com"},
	{"masked codes", "PIN Anda: 12**56, OTP 98**21", "PIN Anda: 12**56, OTP 98**21"},
	{"masked number beside bold", "Nomor 0812****7890 atau **0813**", "Nomor 0812****7890 atau *0813*"},
	{"spaced double underscore", "a __ b __ c", "a __ b __ c"},
	{"snake case", "kolom snake_case_words dan kode_promo", "kolom snake_case_words dan kode_promo"},
	{"intraword double underscore", "nama my__var__name", "nama my__var__name"},
	{"url with underscores", "https://toko.id/promo_ramadan_2026", "https://toko.id/promo_ramadan_2026"},
	{"url with double underscores", "cek https://toko.id/a__b__c ya", "cek https://toko.id/a__b__c ya"},
	{"url with asterisks", "cek https://toko.id/q=**a**/x ya", "cek https://toko.id/q=**a**/x ya"},
	{"url with tilde", "https://toko.id/~~budi~~/x", "https://toko.id/~~budi~~/x"},
	{"www url", "www.toko.id/a__b__", "www.toko.id/a__b__"},
	{"bold around url", "**https://toko.id/a_b**", "*https://toko.id/a_b*"},
	{"email", "budi_santoso@mail.co.id", "budi_santoso@mail.co.id"},
	{"email with double underscores", "kirim ke cs__toko__@mail.com", "kirim ke cs__toko__@mail.com"},
	{"escalation sentinel", "LOW_CONFIDENCE_FALLBACK", "LOW_CONFIDENCE_FALLBACK"},
	{"emoji and plain text", "Halo kak 😊 ada yang bisa dibantu?", "Halo kak 😊 ada yang bisa dibantu?"},

	// A typical gpt-4o-mini reply
	{
		"realistic reply",
		"### Paket Kami\n\nBerikut **paket** yang tersedia:\n\n- **Basic** — Rp 99.000\n- **Pro** — Rp 199.000\n\n---\n\n\n\nInfo lengkap: [klik di sini](https://toko.id/paket_2026)  \n",
		"*Paket Kami*\n\nBerikut *paket* yang tersedia:\n\n• *Basic* — Rp 99.000\n• *Pro* — Rp 199.000\n\nInfo lengkap: klik di sini (https://toko.id/paket_2026)",
	},
}

func TestFormatForWhatsApp(t *testing.T) {
	for _, tc := range waFormatCases {
		t.Run(tc.name, func(t *testing.T) {
			if got := formatForWhatsApp(tc.in); got != tc.want {
				t.Errorf("formatForWhatsApp(%q)\n got: %q\nwant: %q", tc.in, got, tc.want)
			}
		})
	}
}

func TestFormatForWhatsAppIdempotent(t *testing.T) {
	check := func(t *testing.T, in string) {
		t.Helper()
		once := formatForWhatsApp(in)
		if twice := formatForWhatsApp(once); twice != once {
			t.Errorf("not idempotent for %q\n once: %q\ntwice: %q", in, once, twice)
		}
	}

	for _, tc := range waFormatCases {
		check(t, tc.in)
	}

	// Random soup of the tokens the rules key on, so nested and malformed
	// combinations get exercised too. Seeded, so failures reproduce.
	tokens := []string{
		"*", "**", "***", "****", "_", "__", "___", "~", "~~", "`", "```", "#", "## ",
		"- ", "* ", "+ ", "---", "[", "]", "(", ")", "![", "](", "https://a.id/x_y",
		"www.b.id", "c@d.id", "mailto:", " ", " ", "  ", "\n", "\n", "\n\n", "\t",
		"a", "b", "kata", "2", "0812", "Rp", "=", ":", ".", "•",
	}
	rng := rand.New(rand.NewSource(1))
	for i := 0; i < 20000; i++ {
		var sb strings.Builder
		for n := rng.Intn(14) + 1; n > 0; n-- {
			sb.WriteString(tokens[rng.Intn(len(tokens))])
		}
		check(t, sb.String())
	}
}

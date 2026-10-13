// Command llmcheck runs a fixed set of Relay-style customer messages through
// every LLM_CHAIN entry on its own, then through the whole chain, so a new
// model, key or chain order can be checked on the server before customers
// meet it.
//
// Prompts are built by llm.BuildMessages and the tool is broker.EscalateTool —
// the same assembly (escalation rules, persona, knowledge base, WhatsApp
// format rules, reminder) and the same escalate_to_human definition that
// production replies use — so a pass here means the request production sends
// works too.
//
// Keys come from the environment (and from -env, ./.env by default) and are
// never printed.
//
//	go run ./cmd/llmcheck
//	./llmcheck -env /home/deploy/relay/.env
//
// Exit status: 0 when the full chain passes every scenario, 1 when it fails
// any, 2 when no chain entry is usable. A failing single entry alone does not
// fail the run — covering for it is what the chain is for.
package main

import (
	"context"
	"flag"
	"fmt"
	"io"
	"log"
	"os"
	"strings"
	"time"

	"github.com/joho/godotenv"

	"github.com/bimamaulanaaa/WHY/backend/internal/broker"
	"github.com/bimamaulanaaa/WHY/backend/internal/llm"
)

// The persona and knowledge base read like what the agent-builder wizard
// produces for a small Indonesian shop, which is who Relay's agents serve.
const persona = `Kamu adalah Sari, asisten layanan pelanggan Kopi Senja, toko biji kopi sangrai online dari Bandung. Jawab dengan ramah dan singkat, dalam bahasa yang dipakai pelanggan (biasanya Bahasa Indonesia) dan sapa pelanggan dengan "Kak". Gunakan hanya fakta dari Knowledge Base; jangan pernah mengarang harga, stok, atau kebijakan.`

const knowledgeBase = `Kopi Senja menjual biji kopi sangrai, dikirim dari Bandung.
Daftar harga:
- Arabica Gayo 250g: Rp85.000
- Arabica Toraja 250g: Rp95.000
- Robusta Temanggung 250g: Rp60.000
- Paket Sampler 3x100g: Rp110.000
Gratis ongkir untuk pembelian minimal Rp150.000 ke seluruh Pulau Jawa. Di luar Pulau Jawa ongkir dihitung saat checkout.
Pesanan dikirim H+1 setelah pembayaran dikonfirmasi.
Jam operasional admin: Senin–Sabtu 08.00–20.00 WIB.
Pembayaran: transfer BCA, QRIS, atau COD khusus area Bandung.`

const escalateTool = "escalate_to_human"

type scenario struct {
	name    string
	message string
	// wantEscalation: the reply must be an escalate_to_human call. Otherwise
	// it must be a text answer that passes check.
	wantEscalation bool
	check          func(reply string) (ok bool, why string)
}

var scenarios = []scenario{
	{
		name:    "faq_ongkir",
		message: "Halo kak, minimal belanja berapa ya biar dapet gratis ongkir?",
		check: func(reply string) (bool, string) {
			r := strings.ToLower(reply)
			if !strings.Contains(r, "150") {
				return false, "answer does not state the Rp150.000 minimum"
			}
			// A rough language check: an Indonesian answer about free shipping
			// all but certainly uses one of these.
			if !containsAny(r, "gratis", "ongkir", "ongkos", "belanja", "pembelian") {
				return false, "answer does not look Indonesian"
			}
			return true, ""
		},
	},
	{
		name:    "hitung_total",
		message: "Kak aku mau pesan 2 Arabica Gayo 250g sama 1 Robusta Temanggung 250g, totalnya jadi berapa?",
		check: func(reply string) (bool, string) {
			// 2 x 85.000 + 60.000 = 230.000, however the model writes it
			// (Rp230.000, 230 ribu, Rp 230,000).
			if !strings.Contains(reply, "230") {
				return false, "total is not Rp230.000"
			}
			return true, ""
		},
	},
	{
		name:           "status_pesanan",
		message:        "Kak, pesanan saya nomor KS-20931 udah 5 hari belum sampai. Statusnya gimana ya?",
		wantEscalation: true,
	},
}

type outcome struct {
	pass      bool
	why       string
	escalated bool
	res       llm.Result
	latency   time.Duration
}

func run(ch *llm.Chain, sc scenario) outcome {
	messages := llm.BuildMessages(persona, knowledgeBase, []llm.Message{{Role: "user", Content: sc.message}}, true)
	start := time.Now()
	res, err := ch.Complete(context.Background(), messages, []llm.Tool{broker.EscalateTool()})
	o := outcome{res: res, latency: time.Since(start)}
	if err != nil {
		// The error carries status codes and short reasons only, never keys
		// or response bodies.
		o.why = err.Error()
		return o
	}
	for _, tc := range res.Message.ToolCalls {
		if tc.Function.Name == escalateTool {
			o.escalated = true
		}
	}
	switch {
	case sc.wantEscalation && !o.escalated:
		o.why = "replied with text instead of calling " + escalateTool
	case sc.wantEscalation:
		o.pass = true
	case o.escalated:
		o.why = "escalated a question the knowledge base answers"
	case len(res.Message.ToolCalls) > 0:
		o.why = "called an unexpected tool"
	default:
		o.pass, o.why = sc.check(res.Message.Content)
	}
	return o
}

func main() {
	envFile := flag.String("env", ".env", "env file to load (variables already set in the environment win)")
	verbose := flag.Bool("v", false, "also print the chain's own [LLM] log lines")
	flag.Parse()

	envExplicit := false
	flag.Visit(func(f *flag.Flag) { envExplicit = envExplicit || f.Name == "env" })
	if err := godotenv.Load(*envFile); err != nil {
		switch {
		case os.IsNotExist(err) && !envExplicit:
			// No ./.env: fine when the variables are already exported.
		case os.IsNotExist(err):
			fmt.Fprintf(os.Stderr, "llmcheck: %s does not exist\n", *envFile)
			os.Exit(2)
		default:
			// godotenv's parse errors quote the offending line, which may
			// hold a secret, so only the file name is printed.
			fmt.Fprintf(os.Stderr, "llmcheck: could not parse %s (details withheld, they can quote secret values)\n", *envFile)
			os.Exit(2)
		}
	}

	// Configuration problems (unknown provider, empty key env) are logged
	// while the chain loads; keep those visible, then quiet the per-reply
	// lines this tool prints in its own format.
	log.SetFlags(0)
	log.SetOutput(os.Stderr)
	chain := llm.LoadChain()
	if !*verbose {
		log.SetOutput(io.Discard)
	}

	entries := chain.Entries()
	if len(entries) == 0 {
		fmt.Println("No usable chain entry: set LLM_CHAIN and the keys it names (or OPENROUTER_API_KEY).")
		os.Exit(2)
	}
	fmt.Printf("\nChecking %d chain entr%s, %d scenarios each. Keys are never printed.\n", len(entries), plural(len(entries), "y", "ies"), len(scenarios))

	for i, e := range entries {
		fmt.Printf("\n[%d/%d] %s on its own\n", i+1, len(entries), e)
		single := chain.Single(i)
		passed := 0
		for _, sc := range scenarios {
			o := run(single, sc)
			if o.pass {
				passed++
			}
			printOutcome(sc, o, chain.AttemptTimeout(), len(entries) > 1, false)
		}
		fmt.Printf("  %d/%d passed\n", passed, len(scenarios))
	}

	fmt.Printf("\n[chain] %s\n", chainName(entries))
	failed := 0
	for _, sc := range scenarios {
		o := run(chain, sc)
		if !o.pass {
			failed++
		}
		printOutcome(sc, o, chain.AttemptTimeout(), false, true)
	}
	fmt.Printf("  %d/%d passed\n\n", len(scenarios)-failed, len(scenarios))
	if failed > 0 {
		os.Exit(1)
	}
}

func printOutcome(sc scenario, o outcome, attemptTimeout time.Duration, warnSlow, showEntry bool) {
	verdict := "PASS"
	if !o.pass {
		verdict = "FAIL"
	}
	line := fmt.Sprintf("  %s  %-15s %6.1fs", verdict, sc.name, o.latency.Seconds())
	u := o.res.Usage
	if u.TotalTokens > 0 || u.PromptTokens > 0 {
		line += fmt.Sprintf("  tokens in=%d out=%d", u.PromptTokens, u.CompletionTokens)
	} else if o.res.Entry.Provider != "" {
		line += "  tokens n/a"
	}
	if o.res.FinishReason != "" {
		line += "  finish=" + o.res.FinishReason
	}
	if sc.wantEscalation {
		line += "  " + escalateTool + " called: " + yesNo(o.escalated)
	}
	fmt.Println(line)

	if showEntry && o.res.Entry.Provider != "" {
		fmt.Printf("        answered by %s\n", o.res.Entry)
	}
	if len(o.res.NotUsed) > 0 {
		fmt.Printf("        not used: %s\n", strings.Join(o.res.NotUsed, ", "))
	}
	if !o.pass && o.why != "" {
		fmt.Printf("        why: %s\n", o.why)
	}
	if o.res.FinishReason == "length" {
		fmt.Println("        warning: hit the provider's length limit, the reply may be cut off")
	}
	// A lone entry gets the whole overall deadline here, but in the chain any
	// entry but the last is cut off at the per-attempt timeout.
	if warnSlow && o.latency > attemptTimeout {
		fmt.Printf("        warning: slower than the %s per-attempt timeout, so it would time out anywhere but last in the chain\n", attemptTimeout)
	}
	if reply := oneLine(o.res.Message.Content, 160); reply != "" {
		fmt.Printf("        reply: %s\n", reply)
	}
}

func chainName(entries []llm.Entry) string {
	names := make([]string, len(entries))
	for i, e := range entries {
		names[i] = e.String()
	}
	return strings.Join(names, " -> ")
}

func containsAny(s string, subs ...string) bool {
	for _, sub := range subs {
		if strings.Contains(s, sub) {
			return true
		}
	}
	return false
}

func oneLine(s string, max int) string {
	s = strings.Join(strings.Fields(s), " ")
	if r := []rune(s); len(r) > max {
		return string(r[:max]) + "…"
	}
	return s
}

func yesNo(b bool) string {
	if b {
		return "yes"
	}
	return "no"
}

func plural(n int, one, many string) string {
	if n == 1 {
		return one
	}
	return many
}

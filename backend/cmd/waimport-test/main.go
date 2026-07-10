// Standalone parser tester — reads a WhatsApp export file and prints:
//   - the sender list with counts
//   - the first 5 (in, out) pairs for a chosen self
//   - the total pair count
//
// Not wired into main.go; run with:
//   go run ./cmd/waimport-test <path.txt> <self-sender-name>
//
// Delete this file when the voice feature is stable — it's just a devtool.
package main

import (
	"encoding/json"
	"fmt"
	"os"

	"github.com/bimamaulanaaa/WHY/backend/internal/waimport"
)

func main() {
	if len(os.Args) < 3 {
		fmt.Println("usage: waimport-test <path.txt> <self-sender>")
		os.Exit(1)
	}
	raw, err := os.ReadFile(os.Args[1])
	if err != nil {
		fmt.Println("read error:", err)
		os.Exit(1)
	}
	msgs, err := waimport.Parse(raw)
	if err != nil {
		fmt.Println("parse error:", err)
		os.Exit(1)
	}
	fmt.Printf("Parsed %d clean messages\n\n", len(msgs))

	fmt.Println("Senders:")
	for _, s := range waimport.Senders(msgs) {
		fmt.Printf("  %-20s %d messages\n", s.Name, s.Count)
	}

	self := os.Args[2]
	pairs := waimport.PairsForSelf(msgs, self)
	fmt.Printf("\n%d pairs where '%s' replied\n\n", len(pairs), self)

	fmt.Println("First 5 pairs:")
	fmt.Println("=====================================")
	for i, p := range pairs {
		if i >= 5 {
			break
		}
		fmt.Printf("[%d] Customer: %s\n     You: %s\n---\n", i+1, p.In, p.Out)
	}

	if len(os.Args) >= 4 && os.Args[3] == "--dump-all" {
		b, _ := json.MarshalIndent(pairs, "", "  ")
		fmt.Println(string(b))
	}
}

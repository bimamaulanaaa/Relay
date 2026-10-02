package broker

import (
	"regexp"
	"strconv"
	"strings"
)

// WhatsApp renders none of Markdown — it has its own markup: *bold*, _italic_,
// ~strike~ and ```mono```. The LLM writes Markdown out of habit, so without
// this pass customers see literal "**" and "###" in their chat.
//
// The rewrite is deliberately conservative: a single *x* is already WhatsApp
// bold, and anything that only looks like Markdown by accident — arithmetic,
// snake_case, URLs, emails, code — must reach the customer unchanged.
var (
	hrRe      = regexp.MustCompile(`^ {0,3}(?:(?:-[ \t]*){3,}|(?:\*[ \t]*){3,}|(?:_[ \t]*){3,})$`)
	headingRe = regexp.MustCompile(`^ {0,3}#{1,6}(?:[ \t]+(.*?))?(?:[ \t]+#+)?[ \t]*$`)
	bulletRe  = regexp.MustCompile(`^([ \t]*)[-*+][ \t]+(.*)$`)

	inlineCodeRe = regexp.MustCompile("```.+?```|``.+?``|`[^`]+`")
	imageRe      = regexp.MustCompile(`!\[[^\[\]]*\]\(<?((?:[^\s()<>]|\([^\s()<>]*\))+)>?(?:[ \t]+"[^"]*")?\)`)
	linkRe       = regexp.MustCompile(`\[([^\[\]]*)\]\(<?((?:[^\s()<>]|\([^\s()<>]*\))+)>?(?:[ \t]+"[^"]*")?\)`)
	// The last character of a URL may not be punctuation or an emphasis marker,
	// so "**https://x.co**" still reads as bold around an intact URL.
	urlRe   = regexp.MustCompile(`(?:https?://|www\.)[^\s<>\[\]\x{E000}\x{E001}]*[^\s<>()\[\].,;:!?'"*_~\x{E000}\x{E001}]`)
	emailRe = regexp.MustCompile(`[A-Za-z0-9._%+\-]+@[A-Za-z0-9\-]+(?:\.[A-Za-z0-9\-]+)+`)

	// Delimiters may not sit next to whitespace on the inside (CommonMark's
	// flanking rule); that is what keeps "2 ** 3 ** 4" out. They also need a
	// non-word character outside, so intraword runs — my__var__name, masked
	// numbers like 0812****7890, unspaced powers like 5**2 — are never read as
	// emphasis. WhatsApp cannot render markup inside a word anyway.
	//
	// The first and last groups are those outside characters; the star and
	// underscore patterns go through replaceFlanked, which leaves them in place.
	boldItalicStarRe  = regexp.MustCompile(`(^|[^\p{L}\p{N}*])\*\*\*([^\s*](?:.*?[^\s*])??)\*\*\*($|[^\p{L}\p{N}*])`)
	boldItalicUnderRe = regexp.MustCompile(`(^|[^\p{L}\p{N}_])___([^\s_](?:.*?[^\s_])??)___($|[^\p{L}\p{N}_])`)
	boldStarRe        = regexp.MustCompile(`(^|[^\p{L}\p{N}*])\*\*([^\s*](?:.*?[^\s*])??)\*\*($|[^\p{L}\p{N}*])`)
	boldUnderRe       = regexp.MustCompile(`(^|[^\p{L}\p{N}_])__([^\s_](?:.*?[^\s_])??)__($|[^\p{L}\p{N}_])`)
	singleStarRe      = regexp.MustCompile(`(^|[^\p{L}\p{N}*])\*([^\s*](?:[^*]*?[^\s*])??)\*($|[^\p{L}\p{N}*])`)
	// Italic nested in bold, sharing one run of three stars: "**x *y***" and
	// "***y* x**". Plain bold would cut that run in the wrong place and leave
	// a stray star, so these go first.
	boldEndItalicRe   = regexp.MustCompile(`(^|[^\p{L}\p{N}*])\*\*([^\s*][^*]*?[^\p{L}\p{N}*])\*([^\s*](?:[^*]*?[^\s*])??)\*\*\*($|[^\p{L}\p{N}*])`)
	boldStartItalicRe = regexp.MustCompile(`(^|[^\p{L}\p{N}*])\*\*\*([^\s*](?:[^*]*?[^\s*])??)\*([^\p{L}\p{N}*][^*]*?[^\s*])\*\*($|[^\p{L}\p{N}*])`)
	// A *...* span, which is already WhatsApp bold, that may hold **bold**
	// inside it, including at either edge ("***x** y*", "*y **x***").
	starSpanRe = regexp.MustCompile(`(^|[^\p{L}\p{N}*])\*((?:\*\*)?[^\s*](?:.*?[^\s*])??(?:\*\*)?)\*($|[^\p{L}\p{N}*])`)
	strikeRe   = regexp.MustCompile(`~~([^\s~](?:.*?[^\s~])??)~~`)
)

// Protected spans are swapped for private-use placeholders while the emphasis
// rules run, then restored verbatim.
const (
	phOpen  = "\uE000"
	phClose = "\uE001"
)

// formatForWhatsApp converts Markdown in an AI reply to WhatsApp markup.
// It is idempotent: f(f(s)) == f(s).
func formatForWhatsApp(s string) string {
	// A single pass can expose a fresh pattern in nested input (a link inside
	// a link label), so run to a fixed point; that is what makes the function
	// idempotent.
	out := s
	for i := 0; i < 5; i++ {
		next := formatPassWA(out)
		if next == out {
			break
		}
		out = next
	}
	return out
}

func formatPassWA(s string) string {
	lines := strings.Split(s, "\n")
	out := make([]string, 0, len(lines))
	inFence := false
	for _, line := range lines {
		if isFenceToggle(line) {
			inFence = !inFence
			out = append(out, line)
			continue
		}
		if inFence {
			out = append(out, line)
			continue
		}
		line = convertLineWA(strings.TrimRight(line, " \t\r"))
		if line == "" && len(out) > 0 && out[len(out)-1] == "" {
			continue
		}
		out = append(out, line)
	}
	return strings.Trim(strings.Join(out, "\n"), "\n")
}

// isFenceToggle reports whether a line opens or closes a ``` block. A line
// carrying an even number of fences is inline ```mono``` and toggles nothing.
func isFenceToggle(line string) bool {
	t := strings.TrimLeft(line, " \t")
	return strings.HasPrefix(t, "```") && strings.Count(t, "```")%2 == 1
}

func convertLineWA(line string) string {
	// A rule becomes a blank line rather than vanishing, so the section break
	// survives; the blank-run collapse then absorbs any surrounding blanks.
	if hrRe.MatchString(line) {
		return ""
	}
	if m := headingRe.FindStringSubmatch(line); m != nil {
		inner := strings.TrimSpace(convertInlineWA(m[1], true))
		if inner == "" {
			return ""
		}
		return "*" + inner + "*"
	}
	if m := bulletRe.FindStringSubmatch(line); m != nil {
		return m[1] + "• " + convertInlineWA(m[2], false)
	}
	return convertInlineWA(line, false)
}

// convertInlineWA rewrites inline Markdown in one line. In a heading the whole
// line is about to be wrapped in *...*, so inner bold markers are dropped
// rather than converted: WhatsApp cannot nest bold inside bold.
func convertInlineWA(text string, heading bool) string {
	var stash []string
	protect := func(m string) string {
		stash = append(stash, m)
		return phOpen + strconv.Itoa(len(stash)-1) + phClose
	}

	text = inlineCodeRe.ReplaceAllStringFunc(text, protect)
	text = imageRe.ReplaceAllString(text, "${1}")
	text = linkRe.ReplaceAllStringFunc(text, rewriteLinkWA)
	text = urlRe.ReplaceAllStringFunc(text, protect)
	text = emailRe.ReplaceAllStringFunc(text, protect)

	bold := "*"
	if heading {
		bold = ""
	}
	boldItalic := func(m []string) string { return bold + "_" + m[2] + "_" + bold }
	// WhatsApp can put _italic_ inside *bold* but not *bold* inside *bold*, so
	// a Markdown *italic* within the bold text has to become _italic_.
	boldWithItalic := func(m []string) string {
		return bold + replaceFlanked(singleStarRe, m[2], func(i []string) string {
			return "_" + i[2] + "_"
		}) + bold
	}

	text = replaceFlanked(boldItalicStarRe, text, boldItalic)
	text = replaceFlanked(boldItalicUnderRe, text, boldItalic)
	text = replaceFlanked(boldEndItalicRe, text, func(m []string) string {
		return bold + m[2] + "_" + m[3] + "_" + bold
	})
	text = replaceFlanked(boldStartItalicRe, text, func(m []string) string {
		return bold + "_" + m[2] + "_" + m[3] + bold
	})
	// Must run before **bold** is converted: after that the inner pair is a *x*
	// that can no longer be told apart from the span's own stars.
	text = replaceFlanked(starSpanRe, text, func(m []string) string {
		return "*" + replaceFlanked(boldStarRe, m[2], func(b []string) string { return b[2] }) + "*"
	})
	text = replaceFlanked(boldStarRe, text, boldWithItalic)
	text = replaceFlanked(boldUnderRe, text, boldWithItalic)
	if heading {
		text = replaceFlanked(singleStarRe, text, func(m []string) string { return m[2] })
	}
	text = strikeRe.ReplaceAllString(text, "~${1}~")

	// Reverse order, so a placeholder captured inside a later span unwinds too.
	for i := len(stash) - 1; i >= 0; i-- {
		text = strings.Replace(text, phOpen+strconv.Itoa(i)+phClose, stash[i], 1)
	}
	return text
}

// replaceFlanked is ReplaceAllStringFunc for the emphasis patterns, whose
// first and last groups match the character on either side of the delimiters.
// RE2 has no lookaround, so those characters are part of the match; plain
// ReplaceAll would spend the one between "**a** **b**" on the first span and
// skip the second. Here only the delimited part is replaced and scanning
// resumes at the closing flank, so it can open the next span as well.
//
// Resuming mid-string lets ^ match there, which is harmless: the character at
// that point is a closing flank, and no flank class admits the delimiter that
// has to follow ^.
func replaceFlanked(re *regexp.Regexp, s string, fn func(m []string) string) string {
	var b strings.Builder
	done, from := 0, 0
	for from < len(s) {
		loc := re.FindStringSubmatchIndex(s[from:])
		if loc == nil {
			break
		}
		m := make([]string, len(loc)/2)
		for i := range m {
			if loc[2*i] >= 0 {
				m[i] = s[from+loc[2*i] : from+loc[2*i+1]]
			}
		}
		b.WriteString(s[done : from+loc[3]])
		b.WriteString(fn(m))
		done = from + loc[len(loc)-2]
		from = done
	}
	b.WriteString(s[done:])
	return b.String()
}

// rewriteLinkWA turns [label](url) into "label (url)". WhatsApp auto-links
// bare URLs, so a label that merely repeats the URL collapses to the URL.
func rewriteLinkWA(m string) string {
	sub := linkRe.FindStringSubmatch(m)
	label, target := strings.TrimSpace(sub[1]), sub[2]
	shown := target
	for _, scheme := range []string{"mailto:", "tel:"} {
		if strings.HasPrefix(strings.ToLower(shown), scheme) {
			shown = shown[len(scheme):]
		}
	}
	if label == "" || sameLinkTarget(label, target) {
		return shown
	}
	return label + " (" + shown + ")"
}

func sameLinkTarget(a, b string) bool {
	norm := func(s string) string {
		s = strings.ToLower(strings.TrimSpace(s))
		for _, p := range []string{"https://", "http://", "mailto:", "tel:", "www."} {
			s = strings.TrimPrefix(s, p)
		}
		return strings.TrimSuffix(s, "/")
	}
	return norm(a) == norm(b)
}

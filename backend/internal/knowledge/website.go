package knowledge

// Website knowledge source. A URL is ingested as just another row in the
// `documents` table (file_url holds the URL instead of a local path), then
// fetched, stripped to readable text, chunked and embedded into
// document_chunks — the exact same store the file pipeline and the broker's RAG
// lookup already use, so retrieval works with no changes elsewhere.

import (
	"context"
	"fmt"
	"io"
	"log"
	"net"
	"net/http"
	"net/url"
	"os"
	"strings"
	"time"

	"github.com/gin-gonic/gin"
	"golang.org/x/net/html"

	"github.com/bimamaulanaaa/WHY/backend/internal/database"
)

const (
	maxWebsiteBytes    = 5 * 1024 * 1024 // 5 MB of HTML is plenty for a page
	websiteProcTimeout = 3 * time.Minute
)

type addWebsiteReq struct {
	URL         string `json:"url" binding:"required"`
	Title       string `json:"title"`
	Description string `json:"description"`
	Purpose     string `json:"purpose"`
}

// AddWebsite ingests a single web page into the agent's knowledge base.
// POST /agents/:id/documents/url
func (h *Handler) AddWebsite(c *gin.Context) {
	tenantID := c.GetString("tenant_id")
	agentID := c.Param("id")
	schema := database.FormatTenantSchema(tenantID)
	if schema == "" {
		c.JSON(http.StatusUnauthorized, gin.H{"error": "Invalid tenant"})
		return
	}

	var req addWebsiteReq
	if err := c.ShouldBindJSON(&req); err != nil {
		c.JSON(http.StatusBadRequest, gin.H{"error": "url is required"})
		return
	}

	target := strings.TrimSpace(req.URL)
	if !strings.Contains(target, "://") {
		target = "https://" + target // be forgiving of "example.com"
	}
	if err := validatePublicURL(target); err != nil {
		c.JSON(http.StatusBadRequest, gin.H{"error": err.Error()})
		return
	}

	// Provisional title: the user's, or the URL itself until we've fetched the
	// page's <title>.
	autoTitle := req.Title == ""
	title := req.Title
	if title == "" {
		title = target
	}

	var docID string
	q := `INSERT INTO ` + schema + `.documents (agent_id, title, description, purpose, file_url) VALUES ($1, $2, $3, $4, $5) RETURNING id::text`
	if err := database.DB.QueryRow(q, agentID, title, req.Description, req.Purpose, target).Scan(&docID); err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{"error": "Failed to create document record"})
		return
	}

	go processWebsite(schema, docID, target, autoTitle)

	c.JSON(http.StatusOK, gin.H{"success": true, "document_id": docID, "message": "Website queued for processing."})
}

func processWebsite(schema, docID, target string, autoTitle bool) {
	ctx, cancel := context.WithTimeout(context.Background(), websiteProcTimeout)
	defer cancel()

	markFailed := func(reason string) {
		log.Printf("[Knowledge] website %s: %s", docID, reason)
		database.DB.Exec("UPDATE "+schema+".documents SET status = 'FAILED' WHERE id = $1", docID)
	}

	database.DB.Exec("UPDATE "+schema+".documents SET progress = 20 WHERE id = $1", docID)

	pageTitle, text, err := fetchAndExtract(ctx, target)
	if err != nil {
		markFailed(fmt.Sprintf("fetch/extract error: %v", err))
		return
	}
	if strings.TrimSpace(text) == "" {
		markFailed("no readable text found on page")
		return
	}
	if autoTitle && pageTitle != "" {
		database.DB.Exec("UPDATE "+schema+".documents SET title = $1 WHERE id = $2", pageTitle, docID)
	}

	database.DB.Exec("UPDATE "+schema+".documents SET progress = 50 WHERE id = $1", docID)
	chunks := chunkText(text, 750)

	orKey := os.Getenv("OPENROUTER_API_KEY")
	if orKey == "" {
		markFailed("OPENROUTER_API_KEY not set, cannot embed")
		return
	}

	for i, chunk := range chunks {
		if err := ctx.Err(); err != nil {
			markFailed(fmt.Sprintf("processing aborted: %v", err))
			return
		}
		prog := 50 + int((float32(i)/float32(len(chunks)))*45)
		database.DB.Exec("UPDATE "+schema+".documents SET progress = $1 WHERE id = $2", prog, docID)

		embedding, err := getOpenAIEmbedding(ctx, chunk, orKey)
		if err != nil {
			markFailed(fmt.Sprintf("embedding error: %v", err))
			return
		}
		var strVals []string
		for _, v := range embedding {
			strVals = append(strVals, fmt.Sprintf("%f", v))
		}
		vectorStr := "[" + strings.Join(strVals, ",") + "]"

		if _, err := database.DB.Exec(`INSERT INTO `+schema+`.document_chunks (document_id, content, embedding) VALUES ($1, $2, $3)`, docID, chunk, vectorStr); err != nil {
			markFailed(fmt.Sprintf("DB insert error for chunk: %v", err))
			return
		}
	}

	database.DB.Exec("UPDATE "+schema+".documents SET status = 'READY', progress = 100 WHERE id = $1", docID)
	log.Printf("[Knowledge] website %s: done (%d chunks)", docID, len(chunks))
}

// fetchAndExtract downloads the page over an SSRF-guarded client and returns its
// <title> and readable text.
func fetchAndExtract(ctx context.Context, target string) (string, string, error) {
	req, err := http.NewRequestWithContext(ctx, "GET", target, nil)
	if err != nil {
		return "", "", err
	}
	req.Header.Set("User-Agent", "RelayBot/1.0 (+https://relayai.solutions)")

	resp, err := ssrfSafeClient().Do(req)
	if err != nil {
		return "", "", err
	}
	defer resp.Body.Close()
	if resp.StatusCode >= 400 {
		return "", "", fmt.Errorf("page returned status %d", resp.StatusCode)
	}

	body, err := io.ReadAll(io.LimitReader(resp.Body, maxWebsiteBytes))
	if err != nil {
		return "", "", err
	}
	return extractText(strings.NewReader(string(body)))
}

// extractText parses HTML and returns the document title plus the visible text,
// skipping script/style/head boilerplate.
func extractText(r io.Reader) (string, string, error) {
	doc, err := html.Parse(r)
	if err != nil {
		return "", "", err
	}
	var title string
	var sb strings.Builder

	var walk func(*html.Node, bool)
	walk = func(n *html.Node, inBody bool) {
		if n.Type == html.ElementNode {
			switch n.Data {
			case "script", "style", "noscript", "svg", "head":
				if n.Data == "head" {
					// still descend to grab <title>, but don't emit body text
					for c := n.FirstChild; c != nil; c = c.NextSibling {
						walk(c, false)
					}
				}
				return
			case "title":
				if title == "" && n.FirstChild != nil && n.FirstChild.Type == html.TextNode {
					title = strings.TrimSpace(n.FirstChild.Data)
				}
				return
			case "body":
				inBody = true
			case "p", "br", "div", "li", "tr", "h1", "h2", "h3", "h4", "h5", "h6", "section", "article":
				sb.WriteString("\n")
			}
		}
		if n.Type == html.TextNode && inBody {
			if t := strings.TrimSpace(n.Data); t != "" {
				sb.WriteString(t)
				sb.WriteString(" ")
			}
		}
		for c := n.FirstChild; c != nil; c = c.NextSibling {
			walk(c, inBody)
		}
	}
	walk(doc, false)

	return title, collapseWhitespace(sb.String()), nil
}

func collapseWhitespace(s string) string {
	lines := strings.Split(s, "\n")
	out := make([]string, 0, len(lines))
	for _, ln := range lines {
		if t := strings.Join(strings.Fields(ln), " "); t != "" {
			out = append(out, t)
		}
	}
	return strings.Join(out, "\n")
}

// --- SSRF protection ---------------------------------------------------------

// validatePublicURL rejects anything that isn't a plain http(s) URL up front.
// The real defence against DNS rebinding is in ssrfSafeClient's dialer, which
// checks the actual IP at connect time.
func validatePublicURL(raw string) error {
	u, err := url.Parse(raw)
	if err != nil {
		return fmt.Errorf("invalid URL")
	}
	if u.Scheme != "http" && u.Scheme != "https" {
		return fmt.Errorf("only http(s) URLs are allowed")
	}
	if u.Hostname() == "" {
		return fmt.Errorf("URL must include a host")
	}
	return nil
}

// ssrfSafeClient dials only public IPs. The dialer re-resolves and checks the
// address at connect time (including across redirects, which open new
// connections), so a hostname that resolves to a private/loopback/link-local
// address — e.g. the cloud metadata endpoint — is refused.
func ssrfSafeClient() *http.Client {
	dialer := &net.Dialer{Timeout: 10 * time.Second}
	transport := &http.Transport{
		DialContext: func(ctx context.Context, network, addr string) (net.Conn, error) {
			host, port, err := net.SplitHostPort(addr)
			if err != nil {
				return nil, err
			}
			ips, err := net.DefaultResolver.LookupIPAddr(ctx, host)
			if err != nil {
				return nil, err
			}
			for _, ip := range ips {
				if !isPublicIP(ip.IP) {
					return nil, fmt.Errorf("refusing to connect to non-public address %s", ip.IP)
				}
			}
			return dialer.DialContext(ctx, network, net.JoinHostPort(ips[0].IP.String(), port))
		},
		TLSHandshakeTimeout: 10 * time.Second,
	}
	return &http.Client{
		Timeout:   30 * time.Second,
		Transport: transport,
		CheckRedirect: func(req *http.Request, via []*http.Request) error {
			if len(via) >= 5 {
				return fmt.Errorf("too many redirects")
			}
			return nil
		},
	}
}

func isPublicIP(ip net.IP) bool {
	if ip == nil {
		return false
	}
	if ip.IsLoopback() || ip.IsPrivate() || ip.IsUnspecified() ||
		ip.IsLinkLocalUnicast() || ip.IsLinkLocalMulticast() {
		return false
	}
	return true
}

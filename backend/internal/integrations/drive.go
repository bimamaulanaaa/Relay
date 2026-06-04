package integrations

import (
	"encoding/json"
	"errors"
	"fmt"
	"net/http"
	"net/url"

	"github.com/gin-gonic/gin"
)

// Google Drive API v3 listing — used by the agents UI to render a picker
// of the operator's spreadsheets / docs when configuring a Sheets/Docs
// integration. We never read file CONTENTS through Drive — that's what the
// Sheets/Docs APIs are for. Drive here is just a name+id directory.

const (
	mimeSpreadsheet = "application/vnd.google-apps.spreadsheet"
	mimeDocument    = "application/vnd.google-apps.document"

	driveScope = "https://www.googleapis.com/auth/drive.metadata.readonly"
)

type driveFile struct {
	ID           string `json:"id"`
	Name         string `json:"name"`
	ModifiedTime string `json:"modifiedTime"`
}

type driveListResp struct {
	Files []driveFile `json:"files"`
}

// listDriveFiles calls Drive v3 files.list filtered by mimeType. Optional
// `q` matches in the file name (server-side substring). pageSize is capped
// at 50 — the picker is a UI affordance, not a data dump.
func listDriveFiles(token, mimeType, q string) ([]driveFile, error) {
	v := url.Values{}
	queryParts := []string{fmt.Sprintf("mimeType='%s'", mimeType), "trashed=false"}
	if q != "" {
		// Drive's `name contains` operator is the closest equivalent of a
		// type-ahead search. Embed safely — single quotes need escaping.
		escaped := url.QueryEscape(q)
		_ = escaped // kept for reference; the actual escape happens below via Drive's syntax
		safe := escapeDriveString(q)
		queryParts = append(queryParts, fmt.Sprintf("name contains '%s'", safe))
	}
	v.Set("q", joinAnd(queryParts))
	v.Set("fields", "files(id,name,modifiedTime)")
	v.Set("orderBy", "modifiedTime desc")
	v.Set("pageSize", "50")

	req, err := http.NewRequest("GET", "https://www.googleapis.com/drive/v3/files?"+v.Encode(), nil)
	if err != nil {
		return nil, err
	}
	req.Header.Set("Authorization", "Bearer "+token)

	resp, err := googleClient.Do(req)
	if err != nil {
		return nil, err
	}
	defer resp.Body.Close()
	if resp.StatusCode != http.StatusOK {
		var body map[string]interface{}
		_ = json.NewDecoder(resp.Body).Decode(&body)
		return nil, fmt.Errorf("drive list %d: %v", resp.StatusCode, body)
	}
	var out driveListResp
	if err := json.NewDecoder(resp.Body).Decode(&out); err != nil {
		return nil, err
	}
	return out.Files, nil
}

func joinAnd(parts []string) string {
	out := ""
	for i, p := range parts {
		if i > 0 {
			out += " and "
		}
		out += p
	}
	return out
}

func escapeDriveString(s string) string {
	// Drive search syntax: backslash-escape backslashes and single quotes.
	out := make([]rune, 0, len(s))
	for _, r := range s {
		if r == '\\' || r == '\'' {
			out = append(out, '\\')
		}
		out = append(out, r)
	}
	return string(out)
}

// ---- Gin handlers ----------------------------------------------------------

func (h *Handler) ListSpreadsheets(c *gin.Context) {
	h.listDriveResources(c, mimeSpreadsheet)
}

func (h *Handler) ListDocuments(c *gin.Context) {
	h.listDriveResources(c, mimeDocument)
}

func (h *Handler) listDriveResources(c *gin.Context, mimeType string) {
	tenantID := c.GetString("tenant_id")
	if tenantID == "" {
		c.JSON(http.StatusUnauthorized, gin.H{"error": "unauthenticated"})
		return
	}

	if !HasScope(tenantID, driveScope) {
		c.JSON(http.StatusForbidden, gin.H{
			"error":          "drive_scope_missing",
			"required_scope": driveScope,
			"message":        "Workspace's Google connection hasn't granted Drive metadata access yet. Click 'Grant permission' on the resource picker to authorize.",
		})
		return
	}

	token, err := GoogleAccessTokenForTenant(tenantID)
	if err != nil {
		c.JSON(http.StatusBadGateway, gin.H{"error": err.Error()})
		return
	}

	q := c.Query("q")
	files, err := listDriveFiles(token, mimeType, q)
	if err != nil {
		c.JSON(http.StatusBadGateway, gin.H{"error": err.Error()})
		return
	}
	c.JSON(http.StatusOK, gin.H{"files": files})
}

// errDriveScope is here just so callers can identify the specific scope gap
// from outside this package without parsing strings. Kept exported for future
// use.
var ErrDriveScope = errors.New("drive metadata scope not granted")

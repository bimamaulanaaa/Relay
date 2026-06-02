package auth

import (
	"database/sql"
	"encoding/json"
	"errors"
	"fmt"
	"net/http"
	"net/url"
	"os"
	"strings"
	"time"

	"github.com/gin-gonic/gin"

	"github.com/bimamaulanaaa/WHY/backend/internal/database"
)

type GoogleLoginReq struct {
	Credential    string `json:"credential" binding:"required"`
	WorkspaceName string `json:"workspaceName"`
}

type googleTokenInfo struct {
	Iss           string `json:"iss"`
	Aud           string `json:"aud"`
	Sub           string `json:"sub"`
	Email         string `json:"email"`
	EmailVerified string `json:"email_verified"`
	Name          string `json:"name"`
	Picture       string `json:"picture"`
	GivenName     string `json:"given_name"`
	Hd            string `json:"hd"`
	Exp           string `json:"exp"`
	Error         string `json:"error"`
	ErrorDesc     string `json:"error_description"`
}

var googleHTTPClient = &http.Client{Timeout: 10 * time.Second}

func verifyGoogleIDToken(idToken string) (*googleTokenInfo, error) {
	endpoint := "https://oauth2.googleapis.com/tokeninfo?id_token=" + url.QueryEscape(idToken)
	resp, err := googleHTTPClient.Get(endpoint)
	if err != nil {
		return nil, fmt.Errorf("tokeninfo request failed: %w", err)
	}
	defer resp.Body.Close()

	var info googleTokenInfo
	if err := json.NewDecoder(resp.Body).Decode(&info); err != nil {
		return nil, fmt.Errorf("decode tokeninfo: %w", err)
	}
	if resp.StatusCode != http.StatusOK || info.Error != "" {
		msg := info.Error
		if info.ErrorDesc != "" {
			msg = msg + ": " + info.ErrorDesc
		}
		if msg == "" {
			msg = fmt.Sprintf("status %d", resp.StatusCode)
		}
		return nil, errors.New(msg)
	}

	if info.Iss != "https://accounts.google.com" && info.Iss != "accounts.google.com" {
		return nil, errors.New("invalid issuer")
	}

	expected := os.Getenv("GOOGLE_CLIENT_ID")
	if expected == "" {
		return nil, errors.New("GOOGLE_CLIENT_ID not configured on server")
	}
	if info.Aud != expected {
		return nil, errors.New("audience mismatch")
	}

	if info.EmailVerified != "true" {
		return nil, errors.New("email not verified by Google")
	}

	return &info, nil
}

func (h *Handler) GoogleLogin(c *gin.Context) {
	var req GoogleLoginReq
	if err := c.ShouldBindJSON(&req); err != nil {
		c.JSON(http.StatusBadRequest, gin.H{"error": err.Error()})
		return
	}

	info, err := verifyGoogleIDToken(req.Credential)
	if err != nil {
		c.JSON(http.StatusUnauthorized, gin.H{"error": "Google verification failed: " + err.Error()})
		return
	}

	email := strings.ToLower(strings.TrimSpace(info.Email))
	name := info.Name
	if name == "" {
		name = info.GivenName
	}
	if name == "" {
		name = email
	}

	// Try to find existing user by email
	var existing struct {
		ID       string         `db:"id"`
		TenantID string         `db:"tenant_id"`
		Name     string         `db:"name"`
		Email    string         `db:"email"`
		Role     string         `db:"role"`
		Provider sql.NullString `db:"provider"`
	}
	err = database.DB.Get(&existing,
		"SELECT id, tenant_id, name, email, role, provider FROM public.users WHERE email=$1",
		email,
	)

	if err != nil && err != sql.ErrNoRows {
		c.JSON(http.StatusInternalServerError, gin.H{"error": "Database error"})
		return
	}

	if err == nil {
		// User exists — link the Google identity if not already, then issue token.
		if !existing.Provider.Valid || existing.Provider.String != "google" {
			_, _ = database.DB.Exec(
				"UPDATE public.users SET provider='google', provider_id=$1, avatar_url=COALESCE(NULLIF($2,''), avatar_url), updated_at=CURRENT_TIMESTAMP WHERE id=$3",
				info.Sub, info.Picture, existing.ID,
			)
		}

		var w struct {
			Name string `db:"name"`
			Slug string `db:"slug"`
		}
		_ = database.DB.Get(&w, "SELECT name, slug FROM public.tenants WHERE id=$1", existing.TenantID)

		token := generateToken(existing.ID, existing.TenantID)
		c.JSON(http.StatusOK, gin.H{
			"token":     token,
			"agent":     gin.H{"id": existing.ID, "name": existing.Name, "email": existing.Email, "role": existing.Role},
			"workspace": gin.H{"id": existing.TenantID, "name": w.Name, "slug": w.Slug},
		})
		return
	}

	// New user — auto-create a workspace.
	workspaceName := strings.TrimSpace(req.WorkspaceName)
	if workspaceName == "" {
		if info.Hd != "" {
			workspaceName = info.Hd
		} else {
			workspaceName = name + "'s Workspace"
		}
	}
	slug := generateSlug(workspaceName)

	tx, err := database.DB.Beginx()
	if err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{"error": "Transaction failed"})
		return
	}

	var tenantID string
	if err := tx.QueryRow(
		"INSERT INTO public.tenants (name, slug) VALUES ($1, $2) RETURNING id",
		workspaceName, slug,
	).Scan(&tenantID); err != nil {
		tx.Rollback()
		c.JSON(http.StatusInternalServerError, gin.H{"error": "Failed to create tenant"})
		return
	}

	var userID string
	if err := tx.QueryRow(
		`INSERT INTO public.users (tenant_id, name, email, role, provider, provider_id, avatar_url)
		 VALUES ($1, $2, $3, 'OWNER', 'google', $4, $5) RETURNING id`,
		tenantID, name, email, info.Sub, info.Picture,
	).Scan(&userID); err != nil {
		tx.Rollback()
		c.JSON(http.StatusInternalServerError, gin.H{"error": "Failed to create user"})
		return
	}

	if err := tx.Commit(); err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{"error": "Commit failed"})
		return
	}

	if err := database.CreateTenantSchema(tenantID); err != nil {
		_ = err
	}

	token := generateToken(userID, tenantID)
	c.JSON(http.StatusOK, gin.H{
		"token":     token,
		"agent":     gin.H{"id": userID, "name": name, "email": email, "role": "OWNER"},
		"workspace": gin.H{"id": tenantID, "name": workspaceName, "slug": slug},
	})
}

// GoogleConfig exposes the public Google client ID so the frontend can render
// the GSI button without baking the client ID into NEXT_PUBLIC env vars.
func (h *Handler) GoogleConfig(c *gin.Context) {
	c.JSON(http.StatusOK, gin.H{
		"clientId": os.Getenv("GOOGLE_CLIENT_ID"),
		"enabled":  os.Getenv("GOOGLE_CLIENT_ID") != "",
	})
}

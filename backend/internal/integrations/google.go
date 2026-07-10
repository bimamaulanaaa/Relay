package integrations

import (
	"crypto/hmac"
	"crypto/rand"
	"crypto/sha256"
	"encoding/base64"
	"encoding/hex"
	"encoding/json"
	"errors"
	"fmt"
	"io"
	"log"
	"net/http"
	"net/url"
	"os"
	"strings"
	"time"

	"github.com/gin-gonic/gin"
	"github.com/lib/pq"

	"github.com/bimamaulanaaa/WHY/backend/internal/billing"
	"github.com/bimamaulanaaa/WHY/backend/internal/database"
)

// Google OAuth 2.0 Authorization Code flow for tenant-level API access.
//
// Distinct from auth/google.go which handles Sign-in (GIS, ID-token only).
// Here we obtain access + refresh tokens scoped to specific Google APIs so
// the AI agent can call Gmail/Sheets/Docs on behalf of the workspace.

const (
	authURL   = "https://accounts.google.com/o/oauth2/v2/auth"
	tokenURL  = "https://oauth2.googleapis.com/token"
	revokeURL = "https://oauth2.googleapis.com/revoke"

	// Always granted alongside any user-requested scopes so we can show who
	// connected the account in the UI.
	identityScope = "openid email profile"

	// Refresh access tokens this much before they're due to expire so a
	// late-arriving tool call never fails on a freshly-expired token.
	refreshSkew = 60 * time.Second
)

type Handler struct{}

func NewHandler() *Handler { return &Handler{} }

var googleClient = &http.Client{Timeout: 15 * time.Second}

// ---- env helpers ------------------------------------------------------------

func googleClientID() string     { return os.Getenv("GOOGLE_CLIENT_ID") }
func googleClientSecret() string { return os.Getenv("GOOGLE_CLIENT_SECRET") }

func redirectURI() string {
	if v := os.Getenv("GOOGLE_OAUTH_REDIRECT_URL"); v != "" {
		return v
	}
	// Sensible default for local dev; production must override.
	return "http://localhost:3000/api/integrations/oauth/google/callback"
}

func frontendBase() string {
	if v := os.Getenv("FRONTEND_BASE_URL"); v != "" {
		return strings.TrimRight(v, "/")
	}
	return "http://localhost:8081"
}

func stateSecret() string {
	if v := os.Getenv("JWT_SECRET"); v != "" {
		return v
	}
	// Refusing here would block local-dev workflows where JWT_SECRET is
	// already required. Returning empty causes signState to refuse instead.
	return ""
}

// ---- state token (CSRF + tenant binding) ------------------------------------

// state encodes {tenantID, scopes, nonce, exp} and is HMAC-signed so the
// callback can trust the tenant_id without exposing it on the URL.
type stateClaims struct {
	TenantID string   `json:"t"`
	Scopes   []string `json:"s"`
	Nonce    string   `json:"n"`
	Exp      int64    `json:"e"`
	AgentID  string   `json:"a,omitempty"` // agent edit form to reopen after callback
}

func signState(c stateClaims) (string, error) {
	secret := stateSecret()
	if secret == "" {
		return "", errors.New("server missing JWT_SECRET for OAuth state signing")
	}
	payload, err := json.Marshal(c)
	if err != nil {
		return "", err
	}
	body := base64.RawURLEncoding.EncodeToString(payload)
	mac := hmac.New(sha256.New, []byte(secret))
	mac.Write([]byte(body))
	sig := base64.RawURLEncoding.EncodeToString(mac.Sum(nil))
	return body + "." + sig, nil
}

func verifyState(state string) (*stateClaims, error) {
	parts := strings.SplitN(state, ".", 2)
	if len(parts) != 2 {
		return nil, errors.New("malformed state")
	}
	secret := stateSecret()
	if secret == "" {
		return nil, errors.New("server missing JWT_SECRET for OAuth state verification")
	}
	mac := hmac.New(sha256.New, []byte(secret))
	mac.Write([]byte(parts[0]))
	expected := base64.RawURLEncoding.EncodeToString(mac.Sum(nil))
	if !hmac.Equal([]byte(expected), []byte(parts[1])) {
		return nil, errors.New("state signature mismatch")
	}
	raw, err := base64.RawURLEncoding.DecodeString(parts[0])
	if err != nil {
		return nil, err
	}
	var claims stateClaims
	if err := json.Unmarshal(raw, &claims); err != nil {
		return nil, err
	}
	if time.Now().Unix() > claims.Exp {
		return nil, errors.New("state expired")
	}
	return &claims, nil
}

func newNonce() string {
	b := make([]byte, 16)
	_, _ = rand.Read(b)
	return hex.EncodeToString(b)
}

// ---- request/response types -------------------------------------------------

type startReq struct {
	Scopes  []string `json:"scopes"`
	AgentID string   `json:"agent_id"`
}

type startResp struct {
	AuthURL string `json:"auth_url"`
}

type statusResp struct {
	Connected bool     `json:"connected"`
	Email     string   `json:"email,omitempty"`
	Scopes    []string `json:"scopes,omitempty"`
}

// ---- Start: build the consent URL ------------------------------------------

func (h *Handler) Start(c *gin.Context) {
	tenantID := c.GetString("tenant_id")
	if tenantID == "" {
		c.JSON(http.StatusUnauthorized, gin.H{"error": "unauthenticated"})
		return
	}
	// Plan gate: Google Workspace integrations are Pro+.
	plan := billing.CurrentPlan(c.Request.Context(), tenantID)
	if !plan.GoogleIntegrations {
		c.JSON(http.StatusPaymentRequired, gin.H{
			"error":         "plan_feature_locked",
			"message":       "Google Workspace integrations are available on Pro and Business plans.",
			"current_plan":  plan.ID,
			"required_plan": billing.PlanPro,
		})
		return
	}
	if googleClientID() == "" || googleClientSecret() == "" {
		c.JSON(http.StatusServiceUnavailable, gin.H{"error": "Google OAuth not configured on server"})
		return
	}

	var req startReq
	_ = c.ShouldBindJSON(&req) // empty body = identity-only auth

	// Always merge in any scopes already granted to this tenant so
	// incremental authorization preserves them. Google will deduplicate.
	existing := getExistingScopes(tenantID)
	scopes := mergeScopes(existing, req.Scopes)
	if len(scopes) == 0 {
		scopes = []string{}
	}

	state, err := signState(stateClaims{
		TenantID: tenantID,
		Scopes:   req.Scopes, // record what THIS request wanted (for UI)
		Nonce:    newNonce(),
		Exp:      time.Now().Add(15 * time.Minute).Unix(),
		AgentID:  req.AgentID, // reopen this agent's edit form after callback
	})
	if err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{"error": err.Error()})
		return
	}

	scopeStr := identityScope
	if len(scopes) > 0 {
		scopeStr = identityScope + " " + strings.Join(scopes, " ")
	}

	q := url.Values{}
	q.Set("client_id", googleClientID())
	q.Set("redirect_uri", redirectURI())
	q.Set("response_type", "code")
	q.Set("scope", scopeStr)
	q.Set("state", state)
	q.Set("access_type", "offline")        // get a refresh_token
	q.Set("prompt", "consent")             // ensure refresh_token is returned even on re-auth
	q.Set("include_granted_scopes", "true") // incremental authorization

	c.JSON(http.StatusOK, startResp{AuthURL: authURL + "?" + q.Encode()})
}

// ---- Callback: exchange code for tokens, store encrypted -------------------

type googleTokenResp struct {
	AccessToken  string `json:"access_token"`
	RefreshToken string `json:"refresh_token"`
	ExpiresIn    int    `json:"expires_in"`
	Scope        string `json:"scope"`
	IDToken      string `json:"id_token"`
	TokenType    string `json:"token_type"`
	Error        string `json:"error"`
	ErrorDesc    string `json:"error_description"`
}

type googleIDPayload struct {
	Sub   string `json:"sub"`
	Email string `json:"email"`
}

func (h *Handler) Callback(c *gin.Context) {
	if errParam := c.Query("error"); errParam != "" {
		redirectToFrontend(c, "error="+url.QueryEscape(errParam))
		return
	}

	code := c.Query("code")
	state := c.Query("state")
	if code == "" || state == "" {
		redirectToFrontend(c, "error=missing_code_or_state")
		return
	}

	claims, err := verifyState(state)
	if err != nil {
		redirectToFrontend(c, "error=invalid_state")
		return
	}

	tok, err := exchangeCode(code)
	if err != nil {
		log.Printf("[oauth/google] code exchange failed: %v", err)
		redirectToFrontend(c, "error=exchange_failed")
		return
	}
	if tok.RefreshToken == "" {
		// Google omits refresh_token on re-auth if `prompt=consent` was not honored
		// (some accounts cache the consent). Force a re-consent on the next click
		// by surfacing this as an explicit error.
		redirectToFrontend(c, "error=no_refresh_token_grant_again")
		return
	}

	// Pull sub+email out of the ID token so we know who connected.
	sub, email, err := decodeIDToken(tok.IDToken)
	if err != nil {
		log.Printf("[oauth/google] id token decode failed: %v", err)
		redirectToFrontend(c, "error=id_token_decode_failed")
		return
	}

	accessEnc, err := Encrypt([]byte(tok.AccessToken))
	if err != nil {
		log.Printf("[oauth/google] encrypt access token: %v", err)
		redirectToFrontend(c, "error=encryption_failed")
		return
	}
	refreshEnc, err := Encrypt([]byte(tok.RefreshToken))
	if err != nil {
		log.Printf("[oauth/google] encrypt refresh token: %v", err)
		redirectToFrontend(c, "error=encryption_failed")
		return
	}

	expiresAt := time.Now().Add(time.Duration(tok.ExpiresIn) * time.Second)
	grantedScopes := scopeListFromGrant(tok.Scope)

	_, err = database.DB.Exec(`
		INSERT INTO public.oauth_connections
		    (tenant_id, provider, account_sub, account_email,
		     access_token_enc, refresh_token_enc, expires_at, scopes)
		VALUES ($1, 'google', $2, $3, $4, $5, $6, $7)
		ON CONFLICT (tenant_id, provider) DO UPDATE
		SET account_sub = EXCLUDED.account_sub,
		    account_email = EXCLUDED.account_email,
		    access_token_enc = EXCLUDED.access_token_enc,
		    refresh_token_enc = EXCLUDED.refresh_token_enc,
		    expires_at = EXCLUDED.expires_at,
		    scopes = EXCLUDED.scopes,
		    updated_at = CURRENT_TIMESTAMP
	`, claims.TenantID, sub, email, accessEnc, refreshEnc, expiresAt, pq.Array(grantedScopes))
	if err != nil {
		log.Printf("[oauth/google] db upsert failed: %v", err)
		redirectToFrontend(c, "error=db_failed")
		return
	}

	qs := "connected=google&email=" + url.QueryEscape(email)
	if claims.AgentID != "" {
		qs += "&agent=" + url.QueryEscape(claims.AgentID)
	}
	redirectToFrontend(c, qs)
}

func redirectToFrontend(c *gin.Context, qs string) {
	c.Redirect(http.StatusFound, frontendBase()+"/agents?"+qs)
}

func exchangeCode(code string) (*googleTokenResp, error) {
	form := url.Values{}
	form.Set("code", code)
	form.Set("client_id", googleClientID())
	form.Set("client_secret", googleClientSecret())
	form.Set("redirect_uri", redirectURI())
	form.Set("grant_type", "authorization_code")

	resp, err := googleClient.PostForm(tokenURL, form)
	if err != nil {
		return nil, err
	}
	defer resp.Body.Close()
	var tok googleTokenResp
	if err := json.NewDecoder(resp.Body).Decode(&tok); err != nil {
		return nil, err
	}
	if tok.Error != "" {
		return nil, fmt.Errorf("google: %s (%s)", tok.Error, tok.ErrorDesc)
	}
	if tok.AccessToken == "" {
		return nil, errors.New("google returned no access_token")
	}
	return &tok, nil
}

func decodeIDToken(idToken string) (sub, email string, err error) {
	parts := strings.Split(idToken, ".")
	if len(parts) < 2 {
		return "", "", errors.New("not a JWT")
	}
	payload, err := base64.RawURLEncoding.DecodeString(parts[1])
	if err != nil {
		// Some libraries pad
		payload, err = base64.URLEncoding.DecodeString(parts[1])
		if err != nil {
			return "", "", err
		}
	}
	var p googleIDPayload
	if err := json.Unmarshal(payload, &p); err != nil {
		return "", "", err
	}
	return p.Sub, p.Email, nil
}

func scopeListFromGrant(s string) []string {
	parts := strings.Fields(s)
	out := make([]string, 0, len(parts))
	for _, p := range parts {
		// Drop identity scopes from the public list since they're always granted.
		if p == "openid" || p == "email" || p == "profile" ||
			strings.HasPrefix(p, "https://www.googleapis.com/auth/userinfo.") {
			continue
		}
		out = append(out, p)
	}
	return out
}

func mergeScopes(a, b []string) []string {
	seen := map[string]struct{}{}
	out := []string{}
	for _, s := range append(append([]string{}, a...), b...) {
		if s == "" {
			continue
		}
		if _, ok := seen[s]; ok {
			continue
		}
		seen[s] = struct{}{}
		out = append(out, s)
	}
	return out
}

func getExistingScopes(tenantID string) []string {
	var scopes pq.StringArray
	_ = database.DB.QueryRow(
		"SELECT scopes FROM public.oauth_connections WHERE tenant_id=$1 AND provider='google'",
		tenantID,
	).Scan(&scopes)
	return []string(scopes)
}

// ---- Status / Disconnect ---------------------------------------------------

func (h *Handler) Status(c *gin.Context) {
	tenantID := c.GetString("tenant_id")
	if tenantID == "" {
		c.JSON(http.StatusUnauthorized, gin.H{"error": "unauthenticated"})
		return
	}
	var email string
	var scopes pq.StringArray
	err := database.DB.QueryRow(
		"SELECT account_email, scopes FROM public.oauth_connections WHERE tenant_id=$1 AND provider='google'",
		tenantID,
	).Scan(&email, &scopes)
	if err != nil {
		c.JSON(http.StatusOK, statusResp{Connected: false})
		return
	}
	c.JSON(http.StatusOK, statusResp{Connected: true, Email: email, Scopes: []string(scopes)})
}

func (h *Handler) Disconnect(c *gin.Context) {
	tenantID := c.GetString("tenant_id")
	if tenantID == "" {
		c.JSON(http.StatusUnauthorized, gin.H{"error": "unauthenticated"})
		return
	}

	// Best-effort revoke at Google so the refresh token is invalidated
	// even if we get cleaned up from the DB.
	if refresh, err := loadRefreshToken(tenantID); err == nil && refresh != "" {
		form := url.Values{}
		form.Set("token", refresh)
		_, _ = googleClient.PostForm(revokeURL, form)
	}

	if _, err := database.DB.Exec(
		"DELETE FROM public.oauth_connections WHERE tenant_id=$1 AND provider='google'",
		tenantID,
	); err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{"error": "delete failed"})
		return
	}
	c.JSON(http.StatusOK, gin.H{"ok": true})
}

func loadRefreshToken(tenantID string) (string, error) {
	var enc []byte
	err := database.DB.QueryRow(
		"SELECT refresh_token_enc FROM public.oauth_connections WHERE tenant_id=$1 AND provider='google'",
		tenantID,
	).Scan(&enc)
	if err != nil {
		return "", err
	}
	plain, err := Decrypt(enc)
	if err != nil {
		return "", err
	}
	return string(plain), nil
}

// ---- Token resolution used by executeHTTPTool ------------------------------

// GoogleAccessTokenForTenant returns a usable access_token for the tenant's
// Google connection, refreshing if expired/near-expiry. Returns ("", err)
// if the tenant has no connection or refresh failed.
//
// Callers should also check ScopesGrantedForTenant against the action's
// required scope before invoking; otherwise the request will reach Google
// and 403.
func GoogleAccessTokenForTenant(tenantID string) (string, error) {
	var (
		accessEnc  []byte
		refreshEnc []byte
		expiresAt  time.Time
	)
	err := database.DB.QueryRow(`
		SELECT access_token_enc, refresh_token_enc, expires_at
		FROM public.oauth_connections
		WHERE tenant_id=$1 AND provider='google'
	`, tenantID).Scan(&accessEnc, &refreshEnc, &expiresAt)
	if err != nil {
		return "", fmt.Errorf("no google connection for tenant: %w", err)
	}

	if time.Until(expiresAt) > refreshSkew {
		// Still valid.
		plain, err := Decrypt(accessEnc)
		if err != nil {
			return "", err
		}
		return string(plain), nil
	}

	// Refresh.
	refresh, err := Decrypt(refreshEnc)
	if err != nil {
		return "", fmt.Errorf("decrypt refresh: %w", err)
	}

	form := url.Values{}
	form.Set("client_id", googleClientID())
	form.Set("client_secret", googleClientSecret())
	form.Set("refresh_token", string(refresh))
	form.Set("grant_type", "refresh_token")

	resp, err := googleClient.PostForm(tokenURL, form)
	if err != nil {
		return "", err
	}
	defer resp.Body.Close()
	var tok googleTokenResp
	if err := json.NewDecoder(resp.Body).Decode(&tok); err != nil {
		return "", err
	}
	if tok.Error != "" {
		return "", fmt.Errorf("refresh: %s (%s)", tok.Error, tok.ErrorDesc)
	}
	if tok.AccessToken == "" {
		return "", errors.New("refresh returned no access_token")
	}

	newEnc, err := Encrypt([]byte(tok.AccessToken))
	if err != nil {
		return "", err
	}
	newExp := time.Now().Add(time.Duration(tok.ExpiresIn) * time.Second)
	_, _ = database.DB.Exec(`
		UPDATE public.oauth_connections
		SET access_token_enc=$1, expires_at=$2, updated_at=CURRENT_TIMESTAMP
		WHERE tenant_id=$3 AND provider='google'
	`, newEnc, newExp, tenantID)

	return tok.AccessToken, nil
}

// ScopesGrantedForTenant returns the granted scopes for the tenant's Google
// connection, or an empty slice if none.
func ScopesGrantedForTenant(tenantID string) []string {
	var scopes pq.StringArray
	_ = database.DB.QueryRow(
		"SELECT scopes FROM public.oauth_connections WHERE tenant_id=$1 AND provider='google'",
		tenantID,
	).Scan(&scopes)
	return []string(scopes)
}

// HasScope checks whether `required` is in the tenant's granted scopes.
func HasScope(tenantID, required string) bool {
	for _, s := range ScopesGrantedForTenant(tenantID) {
		if s == required {
			return true
		}
	}
	return false
}

// Drop-in helper for callers that just want to consume io.Reader bodies.
var _ = io.Discard

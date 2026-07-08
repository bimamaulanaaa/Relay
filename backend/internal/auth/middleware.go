package auth

import (
	"context"
	"database/sql"
	"log"
	"net/http"
	"strings"
	"sync"
	"time"

	"github.com/gin-gonic/gin"

	"github.com/bimamaulanaaa/WHY/backend/internal/database"
	fbauth "github.com/bimamaulanaaa/WHY/backend/internal/firebase"
)

// verifyAndProvision resolves a Firebase ID token to (userID, tenantID). The
// first time a Firebase account calls into the API we auto-create a matching
// public.users row plus a fresh tenant (workspace + schema). Subsequent calls
// are a single indexed SELECT, so it's cheap.
//
// Callers must not treat a hard-gate 403 (email_not_verified) as a temporary
// error — the client should redirect the user to a "please verify your email"
// screen and ask them to click the Firebase-sent link.
func verifyAndProvision(ctx context.Context, tokenString string) (userID, tenantID string, httpStatus int, err error) {
	if fbauth.Auth == nil {
		return "", "", http.StatusInternalServerError, errNotConfigured
	}

	tok, err := fbauth.Auth.VerifyIDToken(ctx, tokenString)
	if err != nil {
		return "", "", http.StatusUnauthorized, err
	}

	// Hard gate: reject unverified email accounts. Firebase sets this to true
	// automatically for Google sign-in (Google guarantees a verified address)
	// and for email/password accounts only after the user clicks the
	// verification link.
	if verified, _ := tok.Claims["email_verified"].(bool); !verified {
		return "", "", http.StatusForbidden, errEmailNotVerified
	}

	uid := tok.UID
	email, _ := tok.Claims["email"].(string)
	name, _ := tok.Claims["name"].(string)

	err = database.DB.QueryRow(
		"SELECT id, tenant_id FROM public.users WHERE firebase_uid=$1",
		uid,
	).Scan(&userID, &tenantID)
	if err == nil {
		return userID, tenantID, 0, nil
	}
	if err != sql.ErrNoRows {
		return "", "", http.StatusInternalServerError, err
	}

	// First sign-in for this Firebase account → auto-provision workspace.
	userID, tenantID, err = provisionFirebaseUser(uid, email, name)
	if err != nil {
		return "", "", http.StatusInternalServerError, err
	}
	return userID, tenantID, 0, nil
}

// provisionFirebaseUser creates a tenant + user + tenant schema for a
// first-time Firebase account. Serialised per-uid via a small mutex so two
// concurrent requests from the same brand-new user don't race to create two
// workspaces.
func provisionFirebaseUser(firebaseUID, email, displayName string) (userID, tenantID string, err error) {
	unlock := lockUID(firebaseUID)
	defer unlock()

	// After grabbing the lock, re-check in case the sibling request already
	// finished. Belt-and-braces on top of the DB unique constraint.
	err = database.DB.QueryRow(
		"SELECT id, tenant_id FROM public.users WHERE firebase_uid=$1",
		firebaseUID,
	).Scan(&userID, &tenantID)
	if err == nil {
		return userID, tenantID, nil
	}
	if err != sql.ErrNoRows {
		return "", "", err
	}

	name := strings.TrimSpace(displayName)
	if name == "" {
		if at := strings.Index(email, "@"); at > 0 {
			name = email[:at]
		} else {
			name = "Owner"
		}
	}
	workspaceName := name + "'s Workspace"
	slug := workspaceName + "-" + time.Now().Format("20060102150405")

	tx, err := database.DB.Beginx()
	if err != nil {
		return "", "", err
	}
	defer func() {
		if err != nil {
			_ = tx.Rollback()
		}
	}()

	err = tx.QueryRow(
		"INSERT INTO public.tenants (name, slug) VALUES ($1, $2) RETURNING id",
		workspaceName, slug,
	).Scan(&tenantID)
	if err != nil {
		return "", "", err
	}

	err = tx.QueryRow(
		`INSERT INTO public.users (tenant_id, firebase_uid, name, email, role, provider)
		 VALUES ($1, $2, $3, $4, 'OWNER', 'firebase') RETURNING id`,
		tenantID, firebaseUID, name, email,
	).Scan(&userID)
	if err != nil {
		return "", "", err
	}

	if err = tx.Commit(); err != nil {
		return "", "", err
	}

	// Tenant schema creation is best-effort — if it fails we still return
	// success (the user has an account) and log; a background job or manual
	// retry can heal.
	if schemaErr := database.CreateTenantSchema(tenantID); schemaErr != nil {
		log.Printf("auth: tenant schema creation failed for %s: %v", tenantID, schemaErr)
	}
	return userID, tenantID, nil
}

// Middleware verifies the caller's Firebase ID token and populates the request
// context with user_id + tenant_id for the handlers.
func Middleware() gin.HandlerFunc {
	return func(c *gin.Context) {
		authHeader := c.GetHeader("Authorization")
		if !strings.HasPrefix(authHeader, "Bearer ") {
			c.AbortWithStatusJSON(http.StatusUnauthorized, gin.H{"error": "Missing or invalid token"})
			return
		}
		tokenString := strings.TrimPrefix(authHeader, "Bearer ")
		userID, tenantID, status, err := verifyAndProvision(c.Request.Context(), tokenString)
		if err != nil {
			c.AbortWithStatusJSON(status, gin.H{"error": errCodeFor(err)})
			return
		}
		c.Set("user_id", userID)
		c.Set("tenant_id", tenantID)
		c.Next()
	}
}

// WsMiddleware authenticates WebSocket upgrades. Browsers can't set custom
// headers on ws:// so the client passes the Firebase ID token via the ?token
// query param. Same verify + provision path as the HTTP middleware.
func WsMiddleware() gin.HandlerFunc {
	return func(c *gin.Context) {
		tokenString := c.Query("token")
		if tokenString == "" {
			c.AbortWithStatusJSON(http.StatusUnauthorized, gin.H{"error": "Missing token"})
			return
		}
		userID, tenantID, status, err := verifyAndProvision(c.Request.Context(), tokenString)
		if err != nil {
			c.AbortWithStatusJSON(status, gin.H{"error": errCodeFor(err)})
			return
		}
		c.Set("user_id", userID)
		c.Set("tenant_id", tenantID)
		c.Next()
	}
}

// ─── error helpers ──────────────────────────────────────────────────────────

type authErr string

func (e authErr) Error() string { return string(e) }

const (
	errNotConfigured    = authErr("firebase_not_configured")
	errEmailNotVerified = authErr("email_not_verified")
)

// errCodeFor turns internal errors into a client-safe short code so the
// frontend can route them (e.g. show a "verify your email" screen). Anything
// else collapses to a generic "invalid_token" so we don't leak DB errors.
func errCodeFor(err error) string {
	if err == nil {
		return ""
	}
	if ae, ok := err.(authErr); ok {
		return string(ae)
	}
	return "invalid_token"
}

// ─── per-uid provisioning mutex ─────────────────────────────────────────────

var (
	uidLocksMu sync.Mutex
	uidLocks   = map[string]*sync.Mutex{}
)

// lockUID serialises provisioning per Firebase UID. Returns an unlock func.
// Locks stay in the map forever; that's fine — the working set is bounded by
// the number of active users and each entry is a few dozen bytes.
func lockUID(uid string) func() {
	uidLocksMu.Lock()
	m, ok := uidLocks[uid]
	if !ok {
		m = &sync.Mutex{}
		uidLocks[uid] = m
	}
	uidLocksMu.Unlock()
	m.Lock()
	return m.Unlock
}

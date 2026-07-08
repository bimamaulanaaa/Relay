// Package auth used to own JWT + bcrypt password login and Google Sign-In,
// but that whole flow moved to Firebase Auth on the frontend. What's left:
//
//   - Middleware() / WsMiddleware() (see middleware.go): verify the incoming
//     Firebase ID token, auto-provision a workspace on first sign-in, and
//     stash user_id + tenant_id into the request context.
//   - Me(): return the caller's user + workspace info to the frontend.
//
// The old /auth/register and /auth/login endpoints are gone — Firebase's SDK
// on the client handles account creation, email verification, login, and
// password reset. On first authenticated call the middleware creates the
// matching DB rows automatically.
package auth

import (
	"net/http"

	"github.com/gin-gonic/gin"

	"github.com/bimamaulanaaa/WHY/backend/internal/database"
)

type Handler struct{}

func NewHandler() *Handler {
	return &Handler{}
}

// Me returns the authenticated user + workspace so the frontend can render
// the sidebar / avatar without re-querying Firebase for the display name.
// Called on app boot after the frontend confirms Firebase has a signed-in
// user; on the very first call for a new Firebase account the middleware
// will have just provisioned the row that this handler reads.
func (h *Handler) Me(c *gin.Context) {
	userID := c.GetString("user_id")
	tenantID := c.GetString("tenant_id")

	var u struct {
		Name  string `db:"name"`
		Email string `db:"email"`
		Role  string `db:"role"`
	}
	_ = database.DB.Get(&u, "SELECT name, email, role FROM public.users WHERE id=$1", userID)

	var w struct {
		Name string `db:"name"`
		Slug string `db:"slug"`
	}
	_ = database.DB.Get(&w, "SELECT name, slug FROM public.tenants WHERE id=$1", tenantID)

	c.JSON(http.StatusOK, gin.H{
		"agent":     gin.H{"id": userID, "name": u.Name, "email": u.Email, "role": u.Role},
		"workspace": gin.H{"id": tenantID, "name": w.Name, "slug": w.Slug},
	})
}

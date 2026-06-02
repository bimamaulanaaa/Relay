package auth

import (
	"database/sql"
	"net/http"
	"os"
	"time"

	"github.com/gin-gonic/gin"
	"github.com/golang-jwt/jwt/v5"
	"golang.org/x/crypto/bcrypt"

	"github.com/bimamaulanaaa/WHY/backend/internal/database"
)

type Handler struct{}

func NewHandler() *Handler {
	return &Handler{}
}

type RegisterReq struct {
	WorkspaceName string `json:"workspaceName" binding:"required"`
	Name          string `json:"name" binding:"required"`
	Email         string `json:"email" binding:"required,email"`
	Password      string `json:"password" binding:"required,min=8"`
}

func (h *Handler) Register(c *gin.Context) {
	var req RegisterReq
	if err := c.ShouldBindJSON(&req); err != nil {
		c.JSON(http.StatusBadRequest, gin.H{"error": err.Error()})
		return
	}

	// Check email exists
	var exists bool
	err := database.DB.Get(&exists, "SELECT EXISTS(SELECT 1 FROM public.users WHERE email=$1)", req.Email)
	if err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{"error": "Database error"})
		return
	}
	if exists {
		c.JSON(http.StatusBadRequest, gin.H{"error": "Email already in use"})
		return
	}

	// Hash pw
	hash, err := bcrypt.GenerateFromPassword([]byte(req.Password), 10)
	if err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{"error": "Failed to hash password"})
		return
	}

	slug := generateSlug(req.WorkspaceName)

	tx, err := database.DB.Beginx()
	if err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{"error": "Transaction failed"})
		return
	}

	var tenantID string
	err = tx.QueryRow("INSERT INTO public.tenants (name, slug) VALUES ($1, $2) RETURNING id", req.WorkspaceName, slug).Scan(&tenantID)
	if err != nil {
		tx.Rollback()
		c.JSON(http.StatusInternalServerError, gin.H{"error": "Failed to create tenant"})
		return
	}

	var userID string
	err = tx.QueryRow(
		"INSERT INTO public.users (tenant_id, name, email, password_hash, role) VALUES ($1, $2, $3, $4, 'OWNER') RETURNING id",
		tenantID, req.Name, req.Email, string(hash),
	).Scan(&userID)
	if err != nil {
		tx.Rollback()
		c.JSON(http.StatusInternalServerError, gin.H{"error": "Failed to create user"})
		return
	}

	if err := tx.Commit(); err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{"error": "Commit failed"})
		return
	}

	// Create isolated DB schema
	if err := database.CreateTenantSchema(tenantID); err != nil {
		// Log error but proceed (can be retried manually or by a cron)
		_ = err // log.Printf(...)
	}

	token := generateToken(userID, tenantID)

	c.JSON(http.StatusOK, gin.H{
		"token": token,
		"agent": gin.H{"id": userID, "name": req.Name, "email": req.Email, "role": "OWNER"},
		"workspace": gin.H{"id": tenantID, "name": req.WorkspaceName, "slug": slug},
	})
}

type LoginReq struct {
	Email    string `json:"email" binding:"required,email"`
	Password string `json:"password" binding:"required"`
}

func (h *Handler) Login(c *gin.Context) {
	var req LoginReq
	if err := c.ShouldBindJSON(&req); err != nil {
		c.JSON(http.StatusBadRequest, gin.H{"error": err.Error()})
		return
	}

	var u struct {
		ID           string `db:"id"`
		TenantID     string `db:"tenant_id"`
		Name         string `db:"name"`
		Email        string `db:"email"`
		PasswordHash string `db:"password_hash"`
		Role         string `db:"role"`
	}

	err := database.DB.Get(&u, "SELECT id, tenant_id, name, email, password_hash, role FROM public.users WHERE email=$1", req.Email)
	if err == sql.ErrNoRows || bcrypt.CompareHashAndPassword([]byte(u.PasswordHash), []byte(req.Password)) != nil {
		c.JSON(http.StatusUnauthorized, gin.H{"error": "Invalid credentials"})
		return
	}
	if err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{"error": "Database error"})
		return
	}

	var w struct {
		Name string `db:"name"`
		Slug string `db:"slug"`
	}
	_ = database.DB.Get(&w, "SELECT name, slug FROM public.tenants WHERE id=$1", u.TenantID)

	token := generateToken(u.ID, u.TenantID)

	c.JSON(http.StatusOK, gin.H{
		"token": token,
		"agent": gin.H{"id": u.ID, "name": u.Name, "email": u.Email, "role": u.Role},
		"workspace": gin.H{"id": u.TenantID, "name": w.Name, "slug": w.Slug},
	})
}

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
		"agent": gin.H{"id": userID, "name": u.Name, "email": u.Email, "role": u.Role},
		"workspace": gin.H{"id": tenantID, "name": w.Name, "slug": w.Slug},
	})
}

func generateToken(userID, tenantID string) string {
	claims := jwt.MapClaims{
		"sub": userID,
		"tenant_id": tenantID,
		"exp": time.Now().Add(time.Hour * 24 * 7).Unix(),
	}
	token := jwt.NewWithClaims(jwt.SigningMethodHS256, claims)
	t, _ := token.SignedString([]byte(os.Getenv("JWT_SECRET")))
	return t
}

func generateSlug(name string) string {
	// simple logic, would be better using a slug library
	return name + "-" + time.Now().Format("20060102150405")
}

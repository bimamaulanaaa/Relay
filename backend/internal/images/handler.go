package images

import (
	"fmt"
	"net/http"
	"os"
	"path/filepath"
	"strings"
	"time"

	"github.com/bimamaulanaaa/WHY/backend/internal/database"
	"github.com/gin-gonic/gin"
)

type Handler struct{}

func NewHandler() *Handler {
	return &Handler{}
}

// allowedImageExt is the extension allowlist for agent-knowledge image uploads.
// Matches the formats WhatsApp + GoWA reliably forward to recipients.
var allowedImageExt = map[string]string{
	".png":  "image/png",
	".jpg":  "image/jpeg",
	".jpeg": "image/jpeg",
	".webp": "image/webp",
}

const (
	maxImageUploadBytes = 5 * 1024 * 1024 // 5 MB — WhatsApp image cap is ~16 MB but smaller is friendlier on mobile data.
	maxCaptionLen       = 500
	imageSubdir         = "agent-images"
)

// UploadImage handles POST /agents/:id/images.
//
// Multipart fields:
//   - file    (required) — PNG, JPEG, or WebP, ≤ 5 MB
//   - caption (required) — natural-language description the LLM uses to decide
//     when to send this image. Treated as the matching signal at reply time.
func (h *Handler) UploadImage(c *gin.Context) {
	tenantID := c.GetString("tenant_id")
	agentID := c.Param("id")
	schema := database.FormatTenantSchema(tenantID)
	if schema == "" {
		c.JSON(http.StatusUnauthorized, gin.H{"error": "Invalid tenant"})
		return
	}

	caption := strings.TrimSpace(c.PostForm("caption"))
	if caption == "" {
		c.JSON(http.StatusBadRequest, gin.H{"error": "Caption is required"})
		return
	}
	if len(caption) > maxCaptionLen {
		c.JSON(http.StatusBadRequest, gin.H{"error": fmt.Sprintf("Caption exceeds %d characters", maxCaptionLen)})
		return
	}

	c.Request.Body = http.MaxBytesReader(c.Writer, c.Request.Body, maxImageUploadBytes)

	file, err := c.FormFile("file")
	if err != nil {
		c.JSON(http.StatusBadRequest, gin.H{"error": "Image file is required or too large"})
		return
	}
	if file.Size > maxImageUploadBytes {
		c.JSON(http.StatusRequestEntityTooLarge, gin.H{"error": "Image exceeds 5MB limit"})
		return
	}

	ext := strings.ToLower(filepath.Ext(file.Filename))
	mimeType, ok := allowedImageExt[ext]
	if !ok {
		c.JSON(http.StatusBadRequest, gin.H{"error": "Unsupported image type. Use PNG, JPEG, or WebP."})
		return
	}

	uploadDir := filepath.Join("uploads", imageSubdir)
	if err := os.MkdirAll(uploadDir, os.ModePerm); err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{"error": "Failed to prepare upload directory"})
		return
	}

	// Server-controlled filename: agent id + ns timestamp + extension. Avoids
	// path traversal via crafted client filenames and cross-agent collisions.
	fileName := fmt.Sprintf("%s_%d%s", agentID, time.Now().UnixNano(), ext)
	filePath := filepath.Join(uploadDir, fileName)
	if err := c.SaveUploadedFile(file, filePath); err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{"error": "Failed to save image"})
		return
	}

	var imageID string
	insert := `INSERT INTO ` + schema + `.agent_images
		(agent_id, file_path, caption, mime_type, size_bytes)
		VALUES ($1, $2, $3, $4, $5) RETURNING id::text`
	if err := database.DB.QueryRow(insert, agentID, filePath, caption, mimeType, file.Size).Scan(&imageID); err != nil {
		// DB insert failed — clean up the orphaned file so we don't leak storage.
		_ = os.Remove(filePath)
		c.JSON(http.StatusInternalServerError, gin.H{"error": "Failed to create image record"})
		return
	}

	c.JSON(http.StatusOK, gin.H{
		"success":   true,
		"image_id":  imageID,
		"file_path": filePath,
		"caption":   caption,
		"mime_type": mimeType,
		"size":      file.Size,
	})
}

// ListImages handles GET /agents/:id/images.
func (h *Handler) ListImages(c *gin.Context) {
	tenantID := c.GetString("tenant_id")
	agentID := c.Param("id")
	schema := database.FormatTenantSchema(tenantID)
	if schema == "" {
		c.JSON(http.StatusUnauthorized, gin.H{"error": "Invalid tenant"})
		return
	}

	query := `SELECT id::text, file_path, caption, mime_type, size_bytes, created_at
		FROM ` + schema + `.agent_images
		WHERE agent_id = $1
		ORDER BY created_at DESC`
	rows, err := database.DB.Queryx(query, agentID)
	if err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{"error": "Database error"})
		return
	}
	defer rows.Close()

	var images []map[string]interface{}
	for rows.Next() {
		res := make(map[string]interface{})
		_ = rows.MapScan(res)
		for k, v := range res {
			if b, ok := v.([]byte); ok {
				res[k] = string(b)
			}
		}
		images = append(images, res)
	}
	if images == nil {
		images = []map[string]interface{}{}
	}
	c.JSON(http.StatusOK, images)
}

// DeleteImage handles DELETE /agents/:id/images/:imageId.
func (h *Handler) DeleteImage(c *gin.Context) {
	tenantID := c.GetString("tenant_id")
	agentID := c.Param("id")
	imageID := c.Param("imageId")
	schema := database.FormatTenantSchema(tenantID)
	if schema == "" {
		c.JSON(http.StatusUnauthorized, gin.H{"error": "Invalid tenant"})
		return
	}

	var filePath string
	err := database.DB.Get(&filePath,
		"SELECT file_path FROM "+schema+".agent_images WHERE id = $1 AND agent_id = $2",
		imageID, agentID)
	if err == nil && filePath != "" {
		// Constrain os.Remove to the uploads root so a poisoned file_path can't
		// trigger arbitrary file deletion. Mirror knowledge.DeleteDocument.
		if absRoot, rErr := filepath.Abs("uploads"); rErr == nil {
			if absPath, pErr := filepath.Abs(filepath.Clean(filePath)); pErr == nil &&
				strings.HasPrefix(absPath+string(os.PathSeparator), absRoot+string(os.PathSeparator)) {
				_ = os.Remove(absPath)
			}
		}
	}

	if _, err := database.DB.Exec(
		"DELETE FROM "+schema+".agent_images WHERE id = $1 AND agent_id = $2",
		imageID, agentID); err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{"error": "Failed to delete image"})
		return
	}
	c.JSON(http.StatusOK, gin.H{"success": true})
}

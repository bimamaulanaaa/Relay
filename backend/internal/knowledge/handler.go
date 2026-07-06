package knowledge

import (
	"bytes"
	"context"
	"encoding/json"
	"fmt"
	"io"
	"log"
	"mime/multipart"
	"net/http"
	"os"
	"path/filepath"
	"strings"
	"time"

	"github.com/gin-gonic/gin"
	"github.com/bimamaulanaaa/WHY/backend/internal/database"
)

type Handler struct{}

func NewHandler() *Handler {
	return &Handler{}
}

// allowedDocExt is the extension allowlist for knowledge-base document
// uploads. LlamaParse handles these formats.
var allowedDocExt = map[string]bool{
	".pdf": true, ".txt": true, ".md": true,
	".doc": true, ".docx": true, ".html": true, ".htm": true,
	".csv": true, ".xlsx": true, ".pptx": true,
}

const maxDocUploadBytes = 50 * 1024 * 1024 // 50 MB

func (h *Handler) UploadDocument(c *gin.Context) {
	tenantID := c.GetString("tenant_id")
	agentID := c.Param("id")
	schema := database.FormatTenantSchema(tenantID)
	if schema == "" {
		c.JSON(http.StatusUnauthorized, gin.H{"error": "Invalid tenant"})
		return
	}

	title := c.PostForm("title")
	description := c.PostForm("description")
	purpose := c.PostForm("purpose")

	c.Request.Body = http.MaxBytesReader(c.Writer, c.Request.Body, maxDocUploadBytes)

	file, err := c.FormFile("file")
	if err != nil {
		c.JSON(http.StatusBadRequest, gin.H{"error": "File is required or too large"})
		return
	}
	if file.Size > maxDocUploadBytes {
		c.JSON(http.StatusRequestEntityTooLarge, gin.H{"error": "File exceeds 50MB limit"})
		return
	}

	ext := strings.ToLower(filepath.Ext(file.Filename))
	if !allowedDocExt[ext] {
		c.JSON(http.StatusBadRequest, gin.H{"error": "Unsupported file type"})
		return
	}

	// 1. Save file locally with a server-controlled name (prevents path traversal
	// via crafted upload filenames and avoids cross-agent collisions).
	uploadDir := "uploads"
	os.MkdirAll(uploadDir, os.ModePerm)
	fileName := fmt.Sprintf("%s_%d%s", agentID, time.Now().UnixNano(), ext)
	filePath := filepath.Join(uploadDir, fileName)

	if err := c.SaveUploadedFile(file, filePath); err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{"error": "Failed to save file"})
		return
	}

	// Save document to DB to get Document ID
	var docID string
	query := `INSERT INTO ` + schema + `.documents (agent_id, title, description, purpose, file_url) VALUES ($1, $2, $3, $4, $5) RETURNING id::text`
	err = database.DB.QueryRow(query, agentID, title, description, purpose, filePath).Scan(&docID)
	if err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{"error": "Failed to create document record"})
		return
	}

	// Process asynchronously to avoid blocking HTTP response
	go processDocument(schema, docID, filePath)

	c.JSON(http.StatusOK, gin.H{"success": true, "document_id": docID, "message": "Document uploaded and processing started."})
}

func (h *Handler) ListDocuments(c *gin.Context) {
	tenantID := c.GetString("tenant_id")
	agentID := c.Param("id")
	schema := database.FormatTenantSchema(tenantID)

	query := `SELECT id::text, title, description, purpose, status, progress, created_at FROM ` + schema + `.documents WHERE agent_id = $1 ORDER BY created_at DESC`
	rows, err := database.DB.Queryx(query, agentID)
	if err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{"error": "Database error"})
		return
	}
	defer rows.Close()

	var docs []map[string]interface{}
	for rows.Next() {
		res := make(map[string]interface{})
		rows.MapScan(res)
		for k, v := range res {
			if b, ok := v.([]byte); ok {
				res[k] = string(b)
			}
		}
		docs = append(docs, res)
	}

	if docs == nil {
		docs = []map[string]interface{}{}
	}

	c.JSON(http.StatusOK, docs)
}

func (h *Handler) DeleteDocument(c *gin.Context) {
	tenantID := c.GetString("tenant_id")
	agentID := c.Param("id")
	docID := c.Param("docId")
	schema := database.FormatTenantSchema(tenantID)
	if schema == "" {
		c.JSON(http.StatusUnauthorized, gin.H{"error": "Invalid tenant"})
		return
	}

	// Fetch file path to delete local file. Constrain os.Remove to the uploads
	// root so a poisoned file_url can't trigger arbitrary file deletion.
	var filePath string
	err := database.DB.Get(&filePath, "SELECT file_url FROM "+schema+".documents WHERE id = $1 AND agent_id = $2", docID, agentID)
	if err == nil && filePath != "" {
		if absRoot, rErr := filepath.Abs("uploads"); rErr == nil {
			if absPath, pErr := filepath.Abs(filepath.Clean(filePath)); pErr == nil &&
				strings.HasPrefix(absPath+string(os.PathSeparator), absRoot+string(os.PathSeparator)) {
				os.Remove(absPath)
			}
		}
	}

	query := `DELETE FROM ` + schema + `.documents WHERE id = $1 AND agent_id = $2`
	_, err = database.DB.Exec(query, docID, agentID)
	if err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{"error": "Failed to delete document"})
		return
	}

	c.JSON(http.StatusOK, gin.H{"success": true})
}

// docProcessTimeout caps the total wall time of a single document ingest so a
// hung LlamaParse job or a huge embedding loop can't leak goroutines.
const docProcessTimeout = 10 * time.Minute

func processDocument(schema, docID, filePath string) {
	ctx, cancel := context.WithTimeout(context.Background(), docProcessTimeout)
	defer cancel()

	markFailed := func(reason string) {
		log.Printf("[Knowledge] %s for doc %s", reason, docID)
		database.DB.Exec("UPDATE "+schema+".documents SET status = 'FAILED' WHERE id = $1", docID)
	}

	log.Printf("[Knowledge] Starting processing for doc %s", docID)

	// Llama Parse Config
	llamaKey := os.Getenv("LLAMACLOUD_API_KEY")
	if llamaKey == "" {
		markFailed("LLAMACLOUD_API_KEY not set")
		return
	}

	// 1. Upload to LlamaParse
	database.DB.Exec("UPDATE "+schema+".documents SET progress = 10 WHERE id = $1", docID)
	jobID, err := llamaParseUpload(ctx, filePath, llamaKey)
	if err != nil {
		markFailed(fmt.Sprintf("LlamaParse upload error: %v", err))
		return
	}

	// 2. Poll for Completion
	database.DB.Exec("UPDATE "+schema+".documents SET progress = 30 WHERE id = $1", docID)
	markdown, err := llamaParseWaitAndGet(ctx, jobID, llamaKey)
	if err != nil {
		markFailed(fmt.Sprintf("LlamaParse polling error: %v", err))
		return
	}

	// 3. Chunk text
	database.DB.Exec("UPDATE "+schema+".documents SET progress = 70 WHERE id = $1", docID)
	chunks := chunkText(markdown, 750) // ~750 words per chunk

	// 4. Generate Embeddings & Save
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

		prog := 70 + (int((float32(i) / float32(len(chunks))) * 25))
		database.DB.Exec("UPDATE "+schema+".documents SET progress = $1 WHERE id = $2", prog, docID)

		embedding, err := getOpenAIEmbedding(ctx, chunk, orKey)
		if err != nil {
			markFailed(fmt.Sprintf("embedding error: %v", err))
			return
		}

		// Convert []float32 to pgvector format "[v1,v2,...]"
		var strVals []string
		for _, v := range embedding {
			strVals = append(strVals, fmt.Sprintf("%f", v))
		}
		vectorStr := "[" + strings.Join(strVals, ",") + "]"

		insertQuery := `INSERT INTO ` + schema + `.document_chunks (document_id, content, embedding) VALUES ($1, $2, $3)`
		if _, err := database.DB.Exec(insertQuery, docID, chunk, vectorStr); err != nil {
			markFailed(fmt.Sprintf("DB insert error for chunk: %v", err))
			return
		}
	}

	database.DB.Exec("UPDATE "+schema+".documents SET status = 'READY', progress = 100 WHERE id = $1", docID)
	log.Printf("[Knowledge] Completed processing for doc %s", docID)
}

// ParseFileToText extracts plain text from a document so the agent-creation
// wizard can let the setup AI read attached files. Plain-text formats are read
// directly; richer formats (PDF/DOCX/PPTX/XLSX) go through LlamaParse
// synchronously. Returns an error when LlamaParse isn't configured for those.
func ParseFileToText(ctx context.Context, filePath string) (string, error) {
	switch strings.ToLower(filepath.Ext(filePath)) {
	case ".txt", ".md", ".csv", ".html", ".htm":
		b, err := os.ReadFile(filePath)
		if err != nil {
			return "", err
		}
		return string(b), nil
	}

	apiKey := os.Getenv("LLAMACLOUD_API_KEY")
	if apiKey == "" {
		return "", fmt.Errorf("LLAMACLOUD_API_KEY not set")
	}
	jobID, err := llamaParseUpload(ctx, filePath, apiKey)
	if err != nil {
		return "", err
	}
	return llamaParseWaitAndGet(ctx, jobID, apiKey)
}

func llamaParseUpload(ctx context.Context, filePath, apiKey string) (string, error) {
	file, err := os.Open(filePath)
	if err != nil {
		return "", err
	}
	defer file.Close()

	body := &bytes.Buffer{}
	writer := multipart.NewWriter(body)
	part, err := writer.CreateFormFile("file", filepath.Base(filePath))
	if err != nil {
		return "", err
	}
	if _, err := io.Copy(part, file); err != nil {
		return "", err
	}
	writer.Close()

	req, err := http.NewRequestWithContext(ctx, "POST", "https://api.cloud.llamaindex.ai/api/parsing/upload", body)
	if err != nil {
		return "", err
	}
	req.Header.Add("Authorization", "Bearer "+apiKey)
	req.Header.Add("Content-Type", writer.FormDataContentType())

	client := &http.Client{Timeout: 60 * time.Second}
	resp, err := client.Do(req)
	if err != nil {
		return "", err
	}
	defer resp.Body.Close()

	if resp.StatusCode >= 400 {
		return "", fmt.Errorf("LlamaParse upload failed with status: %d", resp.StatusCode)
	}

	var res map[string]interface{}
	json.NewDecoder(resp.Body).Decode(&res)
	if id, ok := res["id"].(string); ok {
		return id, nil
	}
	return "", fmt.Errorf("job id not found in response")
}

func llamaParseWaitAndGet(ctx context.Context, jobID, apiKey string) (string, error) {
	client := &http.Client{Timeout: 60 * time.Second}

	// Poll quickly at first (most small docs finish in 1–3s) then back off so
	// we don't hammer the API on the rare slow job. The original fixed 5s delay
	// added latency to every parse, including tiny ones.
	delay := 800 * time.Millisecond
	const maxDelay = 5 * time.Second
	first := true

	for {
		if first {
			first = false
		} else {
			select {
			case <-ctx.Done():
				return "", ctx.Err()
			case <-time.After(delay):
			}
			if delay < maxDelay {
				delay += 700 * time.Millisecond
				if delay > maxDelay {
					delay = maxDelay
				}
			}
		}

		req, _ := http.NewRequestWithContext(ctx, "GET", "https://api.cloud.llamaindex.ai/api/parsing/job/"+jobID, nil)
		req.Header.Add("Authorization", "Bearer "+apiKey)
		resp, err := client.Do(req)
		if err != nil {
			continue
		}

		var res map[string]interface{}
		json.NewDecoder(resp.Body).Decode(&res)
		resp.Body.Close()

		status, _ := res["status"].(string)
		if status == "SUCCESS" {
			reqMd, _ := http.NewRequestWithContext(ctx, "GET", "https://api.cloud.llamaindex.ai/api/parsing/job/"+jobID+"/result/markdown", nil)
			reqMd.Header.Add("Authorization", "Bearer "+apiKey)
			respMd, errMd := client.Do(reqMd)
			if errMd != nil {
				return "", errMd
			}
			defer respMd.Body.Close()
			var mdRes map[string]interface{}
			json.NewDecoder(respMd.Body).Decode(&mdRes)
			if md, ok := mdRes["markdown"].(string); ok {
				return md, nil
			}
			return "", fmt.Errorf("markdown not found in result")
		} else if status == "ERROR" {
			return "", fmt.Errorf("LlamaParse job failed")
		}
	}
}

func chunkText(text string, wordsPerChunk int) []string {
	words := strings.Fields(text)
	var chunks []string
	
	for i := 0; i < len(words); i += wordsPerChunk {
		end := i + wordsPerChunk
		if end > len(words) {
			end = len(words)
		}
		chunks = append(chunks, strings.Join(words[i:end], " "))
	}
	return chunks
}

// GetOpenAIEmbedding is kept for callers (e.g. the broker's per-message RAG
// lookup) that don't have a context. New code should prefer getOpenAIEmbedding
// with an explicit context so timeouts/cancellation propagate.
func GetOpenAIEmbedding(text, apiKey string) ([]float32, error) {
	ctx, cancel := context.WithTimeout(context.Background(), 60*time.Second)
	defer cancel()
	return getOpenAIEmbedding(ctx, text, apiKey)
}

func getOpenAIEmbedding(ctx context.Context, text, apiKey string) ([]float32, error) {
	payload := map[string]interface{}{
		"input": text,
		"model": "openai/text-embedding-3-small",
	}
	body, _ := json.Marshal(payload)

	req, err := http.NewRequestWithContext(ctx, "POST", "https://openrouter.ai/api/v1/embeddings", bytes.NewBuffer(body))
	if err != nil {
		return nil, err
	}
	req.Header.Add("Authorization", "Bearer "+apiKey)
	req.Header.Add("Content-Type", "application/json")
	req.Header.Add("HTTP-Referer", "http://localhost:3000")
	req.Header.Add("X-Title", "WHY")

	client := &http.Client{Timeout: 60 * time.Second}
	resp, err := client.Do(req)
	if err != nil {
		return nil, err
	}
	defer resp.Body.Close()

	if resp.StatusCode >= 400 {
		return nil, fmt.Errorf("openai error: %d", resp.StatusCode)
	}

	var res struct {
		Data []struct {
			Embedding []float32 `json:"embedding"`
		} `json:"data"`
	}
	if err := json.NewDecoder(resp.Body).Decode(&res); err != nil || len(res.Data) == 0 {
		return nil, fmt.Errorf("failed to decode embedding response")
	}

	return res.Data[0].Embedding, nil
}

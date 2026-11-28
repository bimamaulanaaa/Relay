package gateway_wa

import (
	"bytes"
	"crypto/hmac"
	"crypto/sha256"
	"encoding/hex"
	"encoding/json"
	"fmt"
	"io"
	"log"
	"mime"
	"mime/multipart"
	"net/http"
	"net/textproto"
	"net/url"
	"os"
	"path/filepath"
	"strings"
	"time"

	"github.com/gin-gonic/gin"
	"strconv"

	"github.com/bimamaulanaaa/WHY/backend/internal/billing"
	"github.com/bimamaulanaaa/WHY/backend/internal/broker"
	"github.com/bimamaulanaaa/WHY/backend/internal/database"
	"github.com/bimamaulanaaa/WHY/backend/internal/metrics"
)

// resolveUploadPath turns a public /uploads/... URL into a filesystem path,
// rejecting anything that resolves outside the uploads root.
func resolveUploadPath(publicPath string) (string, error) {
	const root = "uploads"
	rel := strings.TrimPrefix(publicPath, "/uploads/")
	if rel == "" || strings.Contains(rel, "..") {
		return "", fmt.Errorf("traversal attempt: %s", publicPath)
	}
	cleaned := filepath.Join(root, filepath.Clean(rel))
	absRoot, err := filepath.Abs(root)
	if err != nil {
		return "", err
	}
	absPath, err := filepath.Abs(cleaned)
	if err != nil {
		return "", err
	}
	if !strings.HasPrefix(absPath+string(os.PathSeparator), absRoot+string(os.PathSeparator)) {
		return "", fmt.Errorf("path escapes uploads root: %s", publicPath)
	}
	return cleaned, nil
}

// verifyWebhookSignature returns true when the request body matches the HMAC
// signature presented in the X-Hub-Signature-256 header (GoWA's scheme).
// If WHATSAPP_WEBHOOK_SECRET is unset we refuse the request — webhook is open
// otherwise.
func verifyWebhookSignature(header string, body []byte) bool {
	secret := os.Getenv("WHATSAPP_WEBHOOK_SECRET")
	if secret == "" {
		return false
	}
	got := strings.TrimPrefix(header, "sha256=")
	if got == "" {
		return false
	}
	mac := hmac.New(sha256.New, []byte(secret))
	mac.Write(body)
	want := hex.EncodeToString(mac.Sum(nil))
	gotBytes, err := hex.DecodeString(got)
	if err != nil {
		return false
	}
	wantBytes, _ := hex.DecodeString(want)
	return hmac.Equal(gotBytes, wantBytes)
}

var gowaBaseURL = func() string {
	url := os.Getenv("GOWA_BASE_URL")
	if url == "" {
		return "http://gowa:3000"
	}
	return url
}()

// gowaPublicURL is the URL accessible from the browser (for QR image links)
var gowaPublicURL = func() string {
	url := os.Getenv("GOWA_PUBLIC_URL")
	if url == "" {
		return "http://localhost:3001"
	}
	return url
}()

type Handler struct{}

func NewHandler() *Handler {
	return &Handler{}
}

// ensureDevice creates a device in GoWA if it doesn't already exist
func ensureDevice(deviceID string) error {
	payload := map[string]string{"device_id": deviceID}
	buf, _ := json.Marshal(payload)

	client := &http.Client{Timeout: 15 * time.Second}
	req, err := http.NewRequest("POST", gowaBaseURL+"/devices", bytes.NewBuffer(buf))
	if err != nil {
		return err
	}
	req.Header.Set("Content-Type", "application/json")
	resp, err := client.Do(req)
	if err != nil {
		return err
	}
	defer resp.Body.Close()

	// 200 = created, any 2xx is fine; 4xx means it already exists — both are ok
	return nil
}

func (h *Handler) GetQR(c *gin.Context) {
	tenantID, _ := c.Get("tenant_id")
	tenantIDStr := fmt.Sprintf("%v", tenantID)
	
	deviceID := c.Query("device_id")
	newChannel := deviceID == "" // reconnecting an existing channel skips the plan gate
	if deviceID == "" {
		deviceID = fmt.Sprintf("tenant-%s-%d", tenantIDStr, time.Now().UnixNano())
	}

	channelName := c.Query("channel_name")
	if channelName == "" {
		channelName = "WhatsApp"
	}

	// Plan gate: only when we're creating a NEW channel. Existing-device
	// reconnects (device_id already known) always go through — the user
	// paid for those before the plan limit hit.
	if newChannel {
		plan := billing.CurrentPlan(c.Request.Context(), tenantIDStr)
		if plan.MaxWANumbers >= 0 {
			// Count only channels that actually paired — status CONNECTED AND a
			// real phone on file. Abandoned QR attempts (no phone) and
			// disconnected numbers must NOT occupy a slot, otherwise dead "ghost"
			// rows block the user from connecting when nothing is really live.
			var count int
			_ = database.DB.Get(&count, "SELECT COUNT(*) FROM public.channels WHERE tenant_id=$1 AND type='WHATSAPP_UNOFFICIAL' AND status='CONNECTED' AND config->>'phone' IS NOT NULL", tenantIDStr)
			if count >= plan.MaxWANumbers {
				c.JSON(http.StatusPaymentRequired, gin.H{
					"error":         "plan_limit_reached",
					"message":       "Your plan allows a maximum of " + strconv.Itoa(plan.MaxWANumbers) + " WhatsApp number(s). Upgrade to add more.",
					"current_plan":  plan.ID,
					"required_plan": billing.NextPlanID(plan.ID),
				})
				return
			}
		}
		// Housekeeping: clear this tenant's abandoned QR attempts (rows that never
		// paired, so carry no phone) so they can't pile up over time — every new
		// connect used to leave a lingering row behind.
		_, _ = database.DB.Exec("DELETE FROM public.channels WHERE tenant_id=$1 AND type='WHATSAPP_UNOFFICIAL' AND (config->>'phone') IS NULL", tenantIDStr)
	}

	// Step 1: Ensure GoWA device exists
	if err := ensureDevice(deviceID); err != nil {
		c.JSON(http.StatusServiceUnavailable, gin.H{"error": "GoWA service unreachable"})
		return
	}

	// Step 2: Request QR login
	req, _ := http.NewRequest("GET", gowaBaseURL+"/app/login", nil)
	req.Header.Set("X-Device-Id", deviceID)

	client := &http.Client{Timeout: 15 * time.Second}
	resp, err := client.Do(req)
	if err != nil {
		c.JSON(http.StatusServiceUnavailable, gin.H{"error": "GoWA service down"})
		return
	}
	defer resp.Body.Close()

	var data struct {
		Results struct {
			QRLink string `json:"qr_link"`
		} `json:"results"`
	}
	if err := json.NewDecoder(resp.Body).Decode(&data); err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{"error": "Failed to parse GoWA response"})
		return
	}

	// Rewrite gowa's internal QR image URL to the public-facing one. gowa is
	// inconsistent about the host it embeds — older builds return
	// http://gowa:3000/statics/..., v3.4+ returns http://gowa/statics/... (no
	// port). Rebuild from just the path so we're robust to whatever host/port
	// gowa uses; fall back to the legacy string swaps if the URL won't parse.
	qrLink := data.Results.QRLink
	if u, perr := url.Parse(qrLink); perr == nil && u.Path != "" {
		qrLink = strings.TrimRight(gowaPublicURL, "/") + u.Path
	} else {
		qrLink = strings.Replace(qrLink, gowaBaseURL, gowaPublicURL, 1)
		qrLink = strings.Replace(qrLink, "http://gowa:3000", gowaPublicURL, 1)
	}

	// Register the channel in DB with the user-provided name
	_, _ = broker.EnsureChannel(tenantIDStr, "WHATSAPP_UNOFFICIAL", deviceID, channelName)

	c.JSON(http.StatusOK, gin.H{"qr": qrLink, "device_id": deviceID})
}

func (h *Handler) GetStatus(c *gin.Context) {
	tenantID, _ := c.Get("tenant_id")
	tenantIDStr := fmt.Sprintf("%v", tenantID)
	
	deviceID := c.Query("device_id")
	if deviceID == "" {
		deviceID = "tenant-" + tenantIDStr // backward compatibility
	}

	req, _ := http.NewRequest("GET", gowaBaseURL+"/app/status", nil)
	req.Header.Set("X-Device-Id", deviceID)

	client := &http.Client{Timeout: 15 * time.Second}
	resp, err := client.Do(req)
	if err != nil {
		c.JSON(http.StatusOK, gin.H{"connected": false})
		return
	}
	defer resp.Body.Close()

	var data struct {
		Results struct {
			IsConnected bool   `json:"is_connected"`
			IsLoggedIn  bool   `json:"is_logged_in"`
			DeviceID    string `json:"device_id"`
			JID         string `json:"jid"`
		} `json:"results"`
	}
	json.NewDecoder(resp.Body).Decode(&data)
	// GoWA v9 reports the slot id in device_id and the number in jid.
	phone := data.Results.JID
	if phone == "" {
		phone = data.Results.DeviceID
	}

	isConnected := data.Results.IsConnected && data.Results.IsLoggedIn
	if isConnected {
		var currentName string
		var configBytes []byte
		_ = database.DB.QueryRow("SELECT name, config FROM public.channels WHERE tenant_id=$1 AND type='WHATSAPP_UNOFFICIAL' AND config->>'device_id'=$2", tenantIDStr, deviceID).Scan(&currentName, &configBytes)

		// Check sync state on this channel. We only auto-trigger sync when no
		// sync has been started before — running/done both block re-trigger.
		// Legacy `synced=true` (boolean) is treated as `done`.
		var configMap map[string]interface{}
		if len(configBytes) > 0 {
			json.Unmarshal(configBytes, &configMap)
		}
		if configMap == nil {
			configMap = make(map[string]interface{})
		}
		syncStatus, _ := configMap["sync_status"].(string)
		if configMap["synced"] == true && syncStatus == "" {
			syncStatus = "done"
		}
		shouldStartSync := syncStatus == ""

		// Preserve existing channel name
		channelID, _ := broker.EnsureChannel(tenantIDStr, "WHATSAPP_UNOFFICIAL", deviceID, currentName)

		if isConnected {
			reqDevices, _ := http.NewRequest("GET", gowaBaseURL+"/devices", nil)
			respDevices, err := client.Do(reqDevices)
			if err == nil {
				defer respDevices.Body.Close()
				var devData struct {
					Results []struct {
						ID  string `json:"id"`
						JID string `json:"jid"`
					} `json:"results"`
				}
				json.NewDecoder(respDevices.Body).Decode(&devData)
				for _, d := range devData.Results {
					if d.ID == deviceID && d.JID != "" {
						phoneJSON := "\"" + d.JID + "\""
						database.DB.Exec(`UPDATE public.channels SET config = jsonb_set(config, '{phone}', $1::jsonb) WHERE id=$2`, phoneJSON, channelID)
						
						// Evict any other channels using the same phone number to prevent Ghost Channels routing
						database.DB.Exec(`UPDATE public.channels SET status='DISCONNECTED' WHERE config->>'phone' = $1 AND id != $2`, d.JID, channelID)
						break
					}
				}
			}
		}

		// Trigger history sync only when no sync has been started before.
		// SyncHistory itself flips sync_status to "running" then "done" so
		// concurrent /status polls during the first few minutes don't relaunch it.
		if shouldStartSync && channelID != "" {
			log.Printf("[WA Sync] Triggering SyncHistory for tenant %s, device %s, channel %s", tenantIDStr, deviceID, channelID)
			go SyncHistory(tenantIDStr, deviceID, channelID)
		}
	}

	c.JSON(http.StatusOK, gin.H{
		"connected":   isConnected,
		"phone":       phone,
		"sync_status": readSyncStatus(tenantIDStr, deviceID),
	})
}

// readSyncStatus returns the latest sync state for a tenant/device pair.
func readSyncStatus(tenantID, deviceID string) string {
	var status string
	_ = database.DB.QueryRow(
		`SELECT COALESCE(config->>'sync_status', '') FROM public.channels
		 WHERE tenant_id=$1 AND type='WHATSAPP_UNOFFICIAL' AND config->>'device_id'=$2`,
		tenantID, deviceID,
	).Scan(&status)
	return status
}

// Resync forces a fresh history pull for an already-connected device. Useful
// when the initial sync ran before WhatsApp finished streaming history.
func (h *Handler) Resync(c *gin.Context) {
	tenantID, _ := c.Get("tenant_id")
	tenantIDStr := fmt.Sprintf("%v", tenantID)

	deviceID := c.Query("device_id")
	if deviceID == "" {
		c.JSON(http.StatusBadRequest, gin.H{"error": "device_id is required"})
		return
	}

	var channelID string
	err := database.DB.QueryRow(
		`SELECT id FROM public.channels
		 WHERE tenant_id=$1 AND type='WHATSAPP_UNOFFICIAL' AND config->>'device_id'=$2 LIMIT 1`,
		tenantIDStr, deviceID,
	).Scan(&channelID)
	if err != nil || channelID == "" {
		c.JSON(http.StatusNotFound, gin.H{"error": "channel not found"})
		return
	}

	// Reset status so a concurrent /status poll won't dedupe; SyncHistory
	// will flip it back to running/done.
	_, _ = database.DB.Exec(
		`UPDATE public.channels SET config = config - 'sync_status' - 'sync_updated_at' - 'synced' WHERE id=$1`,
		channelID,
	)

	go SyncHistory(tenantIDStr, deviceID, channelID)
	c.JSON(http.StatusOK, gin.H{"started": true})
}

// GetContacts fetches contacts from GoWA
func (h *Handler) GetContacts(c *gin.Context) {
	deviceID := c.Query("device_id")
	if deviceID == "" {
		c.JSON(http.StatusBadRequest, gin.H{"error": "device_id is required"})
		return
	}

	req, _ := http.NewRequest("GET", gowaBaseURL+"/user/my/contacts", nil)
	req.Header.Set("X-Device-Id", deviceID)

	client := &http.Client{Timeout: 15 * time.Second}
	resp, err := client.Do(req)
	if err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{"error": "Failed to fetch contacts"})
		return
	}
	defer resp.Body.Close()

	var data struct {
		Results struct {
			Data []interface{} `json:"data"`
		} `json:"results"`
	}
	json.NewDecoder(resp.Body).Decode(&data)

	c.JSON(http.StatusOK, gin.H{"contacts": data.Results.Data})
}

func (h *Handler) Disconnect(c *gin.Context) {
	tenantID, _ := c.Get("tenant_id")
	tenantIDStr := fmt.Sprintf("%v", tenantID)
	
	deviceID := c.Query("device_id")
	if deviceID == "" {
		deviceID = "tenant-" + tenantIDStr // backward compatibility
	}

	req, _ := http.NewRequest("GET", gowaBaseURL+"/app/logout", nil)
	req.Header.Set("X-Device-Id", deviceID)

	client := &http.Client{Timeout: 15 * time.Second}
	resp, _ := client.Do(req)
	if resp != nil {
		resp.Body.Close()
	}

	broker.DisconnectChannel(tenantIDStr, "WHATSAPP_UNOFFICIAL", deviceID)
	c.JSON(http.StatusOK, gin.H{"success": true})
}

// HandleWebhook receives requests from GoWA. Every event is counted once in
// relay_wa_webhook_events_total, by what became of it.
func (h *Handler) HandleWebhook(c *gin.Context) {
	body, err := io.ReadAll(c.Request.Body)
	if err != nil {
		metrics.WebhookEvent(metrics.WebhookError)
		c.Status(http.StatusBadRequest)
		return
	}
	defer c.Request.Body.Close()

	sig := c.GetHeader("X-Hub-Signature-256")
	if sig == "" {
		sig = c.GetHeader("X-Signature-256")
	}
	if !verifyWebhookSignature(sig, body) {
		log.Printf("[GoWA Webhook] rejected: missing or invalid signature")
		metrics.WebhookEvent(metrics.WebhookRejected)
		c.Status(http.StatusUnauthorized)
		return
	}

	// Acknowledge immediately to GoWA
	c.Status(http.StatusOK)

	// Async processing
	go func(payload []byte) {
		var event struct {
			DeviceID  string `json:"device_id"`
			SessionID string `json:"session_id"`
			Event     string `json:"event"`
			Payload   struct {
				Body      string `json:"body"`
				ChatID    string `json:"chat_id"`
				From      string `json:"from"`
				FromName  string `json:"from_name"`
				ID        string `json:"id"`
				IsFromMe  bool   `json:"is_from_me"`
				Timestamp string `json:"timestamp"`
				Type      string `json:"type"`
				URL       string `json:"url"`
				// A plain path, or an object once the message has a caption
				// (GoWA v9+), so these are decoded by mediaRef.
				Image    json.RawMessage `json:"image"`
				Video    json.RawMessage `json:"video"`
				Audio    json.RawMessage `json:"audio"`
				File     json.RawMessage `json:"file"`
				Document json.RawMessage `json:"document"`
			} `json:"payload"`
		}

		if err := json.Unmarshal(payload, &event); err != nil {
			log.Printf("Failed to unmarshal GoWA webhook: %v", err)
			metrics.WebhookEvent(metrics.WebhookError)
			return
		}

		// device_id is the number's WhatsApp JID; GoWA v9 also sends
		// session_id, the device slot Relay created ("tenant-…"), which
		// matches the channel directly and is what GoWA expects back in
		// X-Device-Id. Older builds omit it and the broker falls back to
		// matching the JID against the channel's phone.
		deviceID := event.SessionID
		if deviceID == "" {
			deviceID = event.DeviceID
		}
		image, video := mediaRef(event.Payload.Image), mediaRef(event.Payload.Video)
		audio := mediaRef(event.Payload.Audio)
		file := mediaRef(event.Payload.File)
		if file == "" {
			file = mediaRef(event.Payload.Document)
		}

		// Receipts, presence and other non-message events, and group chats,
		// which Relay does not handle.
		if event.Event != "message" || event.Payload.From == "" || strings.Contains(event.Payload.ChatID, "@g.us") {
			metrics.WebhookEvent(metrics.WebhookIgnored)
			return
		}

		senderID := event.Payload.From
		direction := "INBOUND"

		if event.Payload.IsFromMe {
			senderID = event.Payload.ChatID
			direction = "OUTBOUND"
		}

		// Clean the @s.whatsapp.net suffix
		senderID = strings.Split(senderID, "@")[0]

		msgType := strings.ToUpper(event.Payload.Type)
		if msgType == "" || msgType == "MESSAGE" {
			msgType = "TEXT"
		}
		
		content := event.Payload.Body
		mediaURL := event.Payload.URL

		// Resolve media from other potential fields
		if mediaURL == "" {
			if image != "" {
				mediaURL = image
			} else if video != "" {
				mediaURL = video
			} else if audio != "" {
				mediaURL = audio
			} else if file != "" {
				mediaURL = file
			}
		}

		// Important: expand internal GoWA paths
		if mediaURL != "" && !strings.HasPrefix(mediaURL, "http") {
			mediaURL = gowaPublicURL + "/" + strings.TrimPrefix(mediaURL, "/")
		}

		// Detect media types if not explicit
		if msgType == "TEXT" && mediaURL != "" {
			if image != "" {
				msgType = "IMAGE"
			} else if video != "" {
				msgType = "VIDEO"
			}
		}

		// CRITICAL: Allow message if either content OR media is present
		if content == "" && mediaURL == "" {
			metrics.WebhookEvent(metrics.WebhookIgnored)
			return // ignore truly empty updates
		}

		// Quick profile enrichment for real-time messages.
		// For outgoing messages (is_from_me=true), event.Payload.FromName is the
		// SENDER's pushname (i.e. the device owner's own name) — never the chat
		// partner's. The conversation row is keyed on the chat partner, so we
		// must always resolve the partner's pushname via senderID in that case.
		client := &http.Client{Timeout: 5 * time.Second}
		var senderName string
		if !event.Payload.IsFromMe {
			senderName = event.Payload.FromName
		}
		if senderName == "" || senderName == senderID {
			if pn := FetchPushName(client, deviceID, senderID); pn != "" {
				senderName = pn
			}
		}
		avatarURL := FetchAvatar(client, deviceID, senderID)

		unifiedMsg := broker.UnifiedMessage{
			ChannelType:   "WHATSAPP_UNOFFICIAL",
			DeviceID:      deviceID,
			ExternalID:    event.Payload.ID,
			Direction:     direction,
			SenderID:      senderID,
			SenderName:    senderName,
			ContentType:   msgType,
			Content:       content,
			MediaURL:      mediaURL,
			ContactAvatar: avatarURL,
		}

		outcome, err := broker.ProcessInboundMessage(unifiedMsg)
		if err != nil {
			log.Printf("Failed to process inbound message: %v", err)
		}
		metrics.WebhookEvent(webhookResult(outcome, err))
	}(body)
}

// mediaRef reads a GoWA media field: a plain path string, or (GoWA v9+, when
// the message has a caption or auto-download is off) an object carrying
// "path" or "url". Anything else yields "".
func mediaRef(raw json.RawMessage) string {
	if len(raw) == 0 {
		return ""
	}
	var s string
	if json.Unmarshal(raw, &s) == nil {
		return s
	}
	var o struct {
		Path string `json:"path"`
		URL  string `json:"url"`
	}
	if json.Unmarshal(raw, &o) != nil {
		return ""
	}
	if o.Path != "" {
		return o.Path
	}
	return o.URL
}

// webhookResult maps what the broker did with a webhook message to the
// webhook metric's result label.
func webhookResult(outcome broker.InboundOutcome, err error) metrics.WebhookResult {
	if err != nil {
		return metrics.WebhookError
	}
	switch outcome {
	case broker.InboundStored:
		return metrics.WebhookProcessed
	case broker.InboundDuplicate:
		return metrics.WebhookDuplicate
	case broker.InboundIgnored:
		return metrics.WebhookIgnored
	}
	return metrics.WebhookError
}

// SendMessage calls GoWA to send outgoing messages and returns the WhatsApp
// message id GoWA assigned to it. GoWA echoes every sent message back through
// the webhook under that same id, so callers store it as the row's
// external_id: the echo then collides with Relay's own row on the
// (conversation_id, external_id) unique key instead of being stored twice.
// The id is "" when GoWA's reply carries none (older builds); the send itself
// still succeeded, and the broker falls back to matching the echo by content.
func SendMessage(phone string, text string, mediaURL string, deviceID string) (string, error) {
	var body bytes.Buffer
	writer := multipart.NewWriter(&body)

	// Add phone
	_ = writer.WriteField("phone", phone)

	endpoint := "/send/message"
	if mediaURL == "" {
		_ = writer.WriteField("message", text)
	} else {
		endpoint = "/send/image"
		mediaKey := "image"

		ext := strings.ToLower(filepath.Ext(mediaURL))
		if ext == ".mp4" || ext == ".mov" || ext == ".avi" || ext == ".mkv" || ext == ".webm" {
			endpoint = "/send/video"
			mediaKey = "video"
		}

		_ = writer.WriteField("caption", text)

		// Check if it's a local file in ./uploads. Resolve and verify the
		// final path is still inside the uploads root so a crafted mediaURL
		// like /uploads/../etc/passwd cannot escape.
		if strings.HasPrefix(mediaURL, "/uploads/") {
			filePath, err := resolveUploadPath(mediaURL)
			if err != nil {
				log.Printf("[WA Send] rejected upload path %s: %v", mediaURL, err)
				return "", fmt.Errorf("invalid media path")
			}
			file, err := os.Open(filePath)
			if err != nil {
				log.Printf("[WA Send] Failed to open local file %s: %v", filePath, err)
			} else {
				defer file.Close()
				
				// Manually create the part header to specify Content-Type
				h := make(textproto.MIMEHeader)
				h.Set("Content-Disposition", fmt.Sprintf(`form-data; name="%s"; filename="%s"`, mediaKey, filepath.Base(filePath)))
				
				contentType := mime.TypeByExtension(filepath.Ext(filePath))
				if contentType == "" {
					contentType = "application/octet-stream"
				}
				h.Set("Content-Type", contentType)

				part, err := writer.CreatePart(h)
				if err == nil {
					_, _ = io.Copy(part, file)
				}
			}
		} else {
			// External URL - some GOWA versions might not support this via multipart
			// but we'll stick to local uploads for now as that's what the user is doing
			_ = writer.WriteField(mediaKey, mediaURL)
		}
	}

	_ = writer.Close()

	req, _ := http.NewRequest("POST", gowaBaseURL+endpoint, &body)
	req.Header.Set("Content-Type", writer.FormDataContentType())
	req.Header.Set("X-Device-Id", deviceID)

	client := &http.Client{Timeout: 15 * time.Second}
	resp, err := client.Do(req)
	if err != nil {
		return "", err
	}
	defer resp.Body.Close()

	// GoWA's reply is a small JSON envelope; the cap only guards against a
	// misbehaving gateway streaming something unbounded at us.
	respBody, _ := io.ReadAll(io.LimitReader(resp.Body, 1<<20))
	if resp.StatusCode != http.StatusOK {
		return "", fmt.Errorf("GoWA error (%d): %s", resp.StatusCode, string(respBody))
	}

	messageID := parseSendMessageID(respBody)
	if messageID == "" {
		log.Printf("[WA Send] GoWA %s reply carried no message_id; echo will be matched by content", endpoint)
	}
	// Every send passes here, so the webhook can tell this message's echo
	// from one the owner typed on the phone and not count it a second time.
	broker.NoteRelaySend(messageID)
	return messageID, nil
}

// parseSendMessageID pulls the sent message's WhatsApp id out of a GoWA
// /send/* reply, shaped {"code":"SUCCESS","results":{"message_id":"3EB0..."}}.
// Anything else (older builds without the field, an unexpected envelope)
// yields "" rather than an error: the message has already gone out by then.
func parseSendMessageID(body []byte) string {
	var data struct {
		Results struct {
			MessageID string `json:"message_id"`
		} `json:"results"`
	}
	if err := json.Unmarshal(body, &data); err != nil {
		return ""
	}
	return strings.TrimSpace(data.Results.MessageID)
}

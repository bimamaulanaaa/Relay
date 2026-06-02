package gateway_wa

import (
	"bytes"
	"encoding/json"
	"fmt"
	"io"
	"log"
	"net/http"
	"os"
	"strings"
	"time"

	"github.com/gin-gonic/gin"
	"github.com/bimamaulanaaa/WHY/backend/internal/broker"
	"github.com/bimamaulanaaa/WHY/backend/internal/database"
)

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

	resp, err := http.Post(gowaBaseURL+"/devices", "application/json", bytes.NewBuffer(buf))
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
	if deviceID == "" {
		deviceID = fmt.Sprintf("tenant-%s-%d", tenantIDStr, time.Now().UnixNano())
	}

	// Step 1: Ensure GoWA device exists
	if err := ensureDevice(deviceID); err != nil {
		c.JSON(http.StatusServiceUnavailable, gin.H{"error": "GoWA service unreachable"})
		return
	}

	// Step 2: Request QR login
	req, _ := http.NewRequest("GET", gowaBaseURL+"/app/login", nil)
	req.Header.Set("X-Device-Id", deviceID)

	client := &http.Client{}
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

	// Rewrite internal GoWA URL to public-facing one
	qrLink := strings.Replace(data.Results.QRLink, gowaBaseURL, gowaPublicURL, 1)
	qrLink = strings.Replace(qrLink, "http://gowa:3000", gowaPublicURL, 1)

	// Register the channel in DB so broker can match tenant
	_, _ = broker.EnsureChannel(tenantIDStr, "WHATSAPP_UNOFFICIAL", deviceID)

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

	client := &http.Client{}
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
		} `json:"results"`
	}
	json.NewDecoder(resp.Body).Decode(&data)

	isConnected := data.Results.IsConnected && data.Results.IsLoggedIn
	if isConnected {
		var currentStatus string
		_ = database.DB.QueryRow("SELECT status FROM public.channels WHERE tenant_id=$1 AND type='WHATSAPP_UNOFFICIAL' AND config->>'device_id'=$2", tenantIDStr, deviceID).Scan(&currentStatus)

		channelID, _ := broker.EnsureChannel(tenantIDStr, "WHATSAPP_UNOFFICIAL", deviceID)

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
						break
					}
				}
			}
		}

		if currentStatus != "CONNECTED" && channelID != "" {
			go SyncHistory(tenantIDStr, deviceID, channelID)
		}
	}

	c.JSON(http.StatusOK, gin.H{
		"connected": isConnected,
		"phone":     data.Results.DeviceID,
	})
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

	client := &http.Client{}
	resp, _ := client.Do(req)
	if resp != nil {
		resp.Body.Close()
	}

	broker.DisconnectChannel(tenantIDStr, "WHATSAPP_UNOFFICIAL", deviceID)
	c.JSON(http.StatusOK, gin.H{"success": true})
}

// HandleWebhook receives requests from GoWA
func (h *Handler) HandleWebhook(c *gin.Context) {
	body, err := io.ReadAll(c.Request.Body)
	if err != nil {
		c.Status(http.StatusBadRequest)
		return
	}
	defer c.Request.Body.Close()

	// Acknowledge immediately to GoWA
	c.Status(http.StatusOK)

	// Async processing
	go func(payload []byte) {
		log.Printf("[DEBUG GoWA Webhook] RAW PAYLOAD: %s", string(payload))

		var event struct {
			DeviceID string `json:"device_id"`
			Event    string `json:"event"`
			Payload  struct {
				Body      string `json:"body"`
				ChatID    string `json:"chat_id"`
				From      string `json:"from"`
				FromName  string `json:"from_name"`
				ID        string `json:"id"`
				IsFromMe  bool   `json:"is_from_me"`
				Timestamp string `json:"timestamp"`
			} `json:"payload"`
		}

		if err := json.Unmarshal(payload, &event); err != nil {
			log.Printf("Failed to unmarshal GoWA webhook: %v", err)
			return
		}

		if event.Event != "message" || event.Payload.IsFromMe || event.Payload.From == "" {
			return
		}

		senderID := event.Payload.From
		// Clean the @s.whatsapp.net suffix
		senderID = strings.Split(senderID, "@")[0]

		msgType := "TEXT"
		content := event.Payload.Body
		if content == "" {
			return // ignore empty updates
		}

		unifiedMsg := broker.UnifiedMessage{
			ChannelType: "WHATSAPP_UNOFFICIAL",
			DeviceID:    event.DeviceID,
			ExternalID:  event.Payload.ID,
			Direction:   "INBOUND",
			SenderID:    senderID,
			SenderName:  event.Payload.FromName,
			ContentType: msgType,
			Content:     content,
			// MediaURL not easily available in this basic v8 text webhook format, leaving blank for now
		}

		if err := broker.ProcessInboundMessage(unifiedMsg); err != nil {
			log.Printf("Failed to process inbound message: %v", err)
		}
	}(body)
}

// SendMessage calls GoWA to send outgoing messages
func SendMessage(phone string, text string, mediaURL string, deviceID string) error {
	endpoint := "/send/message"
	payload := map[string]interface{}{
		"phone":      phone,
		"message":    text,
		"is_forward": false,
	}

	if mediaURL != "" {
		endpoint = "/send/image"
		payload = map[string]interface{}{
			"phone":   phone,
			"caption": text,
			"url":     mediaURL,
		}
	}

	buf, _ := json.Marshal(payload)
	req, _ := http.NewRequest("POST", gowaBaseURL+endpoint, bytes.NewBuffer(buf))
	req.Header.Set("Content-Type", "application/json")
	req.Header.Set("X-Device-Id", deviceID)

	client := &http.Client{}
	resp, err := client.Do(req)
	if err != nil {
		return err
	}
	defer resp.Body.Close()

	if resp.StatusCode >= 400 {
		return fmt.Errorf("failed to send: %s", resp.Status)
	}

	return nil
}

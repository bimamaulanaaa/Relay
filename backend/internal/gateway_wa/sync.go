package gateway_wa

import (
	"encoding/json"
	"log"
	"net/http"
	"strings"
	"time"

	"github.com/satuchat/backend/internal/broker"
)

// SyncHistory fetches recent chats and their messages from GoWA
func SyncHistory(tenantID, deviceID, channelID string) {
	// Give GoWA a few seconds to stabilize connection before hammering its API
	time.Sleep(2 * time.Second)

	client := &http.Client{Timeout: 30 * time.Second}
	req, _ := http.NewRequest("GET", gowaBaseURL+"/chats", nil)
	req.Header.Set("X-Device-Id", deviceID)

	resp, err := client.Do(req)
	if err != nil {
		log.Printf("[WA Sync] Failed to fetch history chats: %v", err)
		return
	}
	defer resp.Body.Close()

	if resp.StatusCode != 200 {
		log.Printf("[WA Sync] Error status from /chats: %d", resp.StatusCode)
		return
	}

	var chatsData struct {
		Results struct {
			Data []struct {
				JID  string `json:"jid"`
				Name string `json:"name"`
			} `json:"data"`
		} `json:"results"`
	}

	if err := json.NewDecoder(resp.Body).Decode(&chatsData); err != nil {
		log.Printf("[WA Sync] Decode error: %v", err)
		return
	}

	for _, chat := range chatsData.Results.Data {
		// Only sync user chats, optionally ignore broadcast or status
		if strings.HasSuffix(chat.JID, "@s.whatsapp.net") || strings.HasSuffix(chat.JID, "@g.us") {
			go syncChatMessages(client, tenantID, deviceID, channelID, chat.JID, chat.Name)
		}
	}
}

func syncChatMessages(client *http.Client, tenantID, deviceID, channelID, jid, name string) {
	req, _ := http.NewRequest("GET", gowaBaseURL+"/chat/"+jid+"/messages", nil)
	req.Header.Set("X-Device-Id", deviceID)

	resp, err := client.Do(req)
	if err != nil {
		return
	}
	defer resp.Body.Close()

	var msgData struct {
		Results struct {
			Data []struct {
				ID        string `json:"id"`
				Content   string `json:"content"`
				Timestamp string `json:"timestamp"`
				IsFromMe  bool   `json:"is_from_me"`
			} `json:"data"`
		} `json:"results"`
	}

	if err := json.NewDecoder(resp.Body).Decode(&msgData); err != nil {
		return
	}

	var msgs []broker.HistoricalMessage
	for _, m := range msgData.Results.Data {
		dir := "INBOUND"
		if m.IsFromMe {
			dir = "OUTBOUND"
		}
		
		t, err := time.Parse(time.RFC3339, m.Timestamp)
		if err != nil {
			t = time.Now()
		}
		
		msgs = append(msgs, broker.HistoricalMessage{
			ExternalID: m.ID,
			Direction:  dir,
			Content:    m.Content,
			Timestamp:  t,
		})
	}

	contactID := strings.Split(jid, "@")[0]
	if name == "" {
		name = contactID
	}

	broker.InsertHistoricalSync(tenantID, channelID, contactID, name, msgs)
}

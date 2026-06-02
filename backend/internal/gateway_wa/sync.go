package gateway_wa

import (
	"encoding/json"
	"log"
	"net/http"
	"strings"
	"time"

	"github.com/bimamaulanaaa/WHY/backend/internal/broker"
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
		log.Printf("[WA Sync:%s] Error status from /chats: %d", tenantID, resp.StatusCode)
		return
	}
	log.Printf("[WA Sync:%s] Successfully fetched /chats. Parsing...", tenantID)

	var chatsData struct {
		Results struct {
			Data []struct {
				JID  string `json:"jid"`
				Name string `json:"name"`
			} `json:"data"`
		} `json:"results"`
	}

	if err := json.NewDecoder(resp.Body).Decode(&chatsData); err != nil {
		log.Printf("[WA Sync:%s] Decode error: %v", tenantID, err)
		return
	}
	
	log.Printf("[WA Sync:%s] Parsed %d chats from GoWA.", tenantID, len(chatsData.Results.Data))

	for _, chat := range chatsData.Results.Data {
		// Only sync user chats, optionally ignore broadcast or status
		if strings.HasSuffix(chat.JID, "@s.whatsapp.net") || strings.HasSuffix(chat.JID, "@g.us") {
			log.Printf("[WA Sync:%s] Queued sync for chat JID: %s", tenantID, chat.JID)
			go syncChatMessages(client, tenantID, deviceID, channelID, chat.JID, chat.Name)
		}
	}
	log.Printf("[WA Sync:%s] Finished dispatching sync workers.", tenantID)
}

func syncChatMessages(client *http.Client, tenantID, deviceID, channelID, jid, name string) {
	req, _ := http.NewRequest("GET", gowaBaseURL+"/chat/"+jid+"/messages", nil)
	req.Header.Set("X-Device-Id", deviceID)

	resp, err := client.Do(req)
	if err != nil {
		log.Printf("[WA Sync:%s] Failed to fetch msgs for %s: %v", tenantID, jid, err)
		return
	}
	defer resp.Body.Close()

	if resp.StatusCode != 200 {
		log.Printf("[WA Sync:%s] /chat/%s/messages non-200 status: %d", tenantID, jid, resp.StatusCode)
		return
	}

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
		log.Printf("[WA Sync:%s] Failed to decode msgs for %s: %v", tenantID, jid, err)
		return
	}
	log.Printf("[WA Sync:%s] Parsed %d messages for %s", tenantID, len(msgData.Results.Data), jid)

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

	err = broker.InsertHistoricalSync(tenantID, channelID, contactID, name, msgs)
	if err != nil {
		log.Printf("[WA Sync:%s] InsertHistory error for %s: %v", tenantID, jid, err)
	} else {
		log.Printf("[WA Sync:%s] Successfully saved %d messages for %s", tenantID, len(msgs), jid)
	}
}

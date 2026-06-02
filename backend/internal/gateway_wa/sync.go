package gateway_wa

import (
	"encoding/json"
	"log"
	"net/http"
	"net/url"
	"strings"
	"sync"
	"time"

	"github.com/bimamaulanaaa/WHY/backend/internal/broker"
	"github.com/bimamaulanaaa/WHY/backend/internal/database"
)

// syncPasses controls when SyncHistory polls GoWA for chats. WhatsApp pushes
// history in waves over the first few minutes after a fresh login, so a single
// fetch right after connection only catches whatever GoWA has buffered so far.
// We retry on a backoff so the conversation list fills in like WhatsApp Web.
var syncPasses = []time.Duration{
	5 * time.Second,
	30 * time.Second,
	60 * time.Second,
	2 * time.Minute,
	5 * time.Minute,
}

// SyncHistory pulls all chats and their messages from GoWA into the tenant's
// inbox. It runs multiple passes over ~8 minutes because WhatsApp streams
// history asynchronously after the QR scan completes. Insertion is idempotent
// (ON CONFLICT external_id), so re-runs only add new messages.
func SyncHistory(tenantID, deviceID, channelID string) {
	setSyncStatus(channelID, "running")
	defer setSyncStatus(channelID, "done")

	client := &http.Client{Timeout: 30 * time.Second}
	prevChatCount := -1

	for i, wait := range syncPasses {
		time.Sleep(wait)
		log.Printf("[WA Sync:%s] Pass %d/%d for device %s", tenantID, i+1, len(syncPasses), deviceID)

		count := runSyncPass(client, tenantID, deviceID, channelID)
		if count == 0 && i == 0 {
			// GoWA likely hasn't received any history yet; keep retrying.
			continue
		}
		// Stop early once two consecutive passes find no new chats.
		if count == prevChatCount {
			log.Printf("[WA Sync:%s] Chat count stable at %d, ending sync early", tenantID, count)
			return
		}
		prevChatCount = count
	}
}

// syncWorkers caps how many per-chat message fetches run concurrently within
// a single SyncHistory pass. Tenants with thousands of chats would otherwise
// spawn a goroutine + GoWA HTTP call per chat and hammer the gateway.
const syncWorkers = 8

// runSyncPass executes one round of /chats fetching and dispatches per-chat
// message syncs. Returns the number of individual chats discovered. Per-chat
// work is fanned out across a bounded pool so the GoWA gateway and the DB
// pool aren't overwhelmed on large tenants.
func runSyncPass(client *http.Client, tenantID, deviceID, channelID string) int {
	req, _ := http.NewRequest("GET", gowaBaseURL+"/chats", nil)
	req.Header.Set("X-Device-Id", deviceID)

	resp, err := client.Do(req)
	if err != nil {
		log.Printf("[WA Sync:%s] /chats fetch error: %v", tenantID, err)
		return 0
	}
	defer resp.Body.Close()

	if resp.StatusCode != 200 {
		log.Printf("[WA Sync:%s] /chats non-200: %d", tenantID, resp.StatusCode)
		return 0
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
		log.Printf("[WA Sync:%s] /chats decode error: %v", tenantID, err)
		return 0
	}

	sem := make(chan struct{}, syncWorkers)
	var wg sync.WaitGroup

	individual := 0
	for _, chat := range chatsData.Results.Data {
		// Only sync 1-1 user chats; skip groups (@g.us) and broadcasts.
		if !strings.HasSuffix(chat.JID, "@s.whatsapp.net") {
			continue
		}
		individual++

		jid := chat.JID
		rawName := chat.Name

		wg.Add(1)
		sem <- struct{}{}
		go func() {
			defer wg.Done()
			defer func() { <-sem }()

			contactID := strings.Split(jid, "@")[0]
			contactName := rawName
			if contactName == "" || contactName == contactID {
				if pn := FetchPushName(client, deviceID, contactID); pn != "" && pn != contactID {
					contactName = pn
				}
			}
			avatarURL := FetchAvatar(client, deviceID, contactID)

			syncChatMessages(client, tenantID, deviceID, channelID, jid, contactName, avatarURL)
		}()
	}
	wg.Wait()

	log.Printf("[WA Sync:%s] Pass discovered %d individual chats (total payload %d)", tenantID, individual, len(chatsData.Results.Data))
	return individual
}

func syncChatMessages(client *http.Client, tenantID, deviceID, channelID, jid, name, avatar string) {
	req, _ := http.NewRequest("GET", gowaBaseURL+"/chat/"+url.PathEscape(jid)+"/messages", nil)
	req.Header.Set("X-Device-Id", deviceID)

	resp, err := client.Do(req)
	if err != nil {
		log.Printf("[WA Sync:%s] /chat/%s/messages error: %v", tenantID, jid, err)
		return
	}
	defer resp.Body.Close()

	if resp.StatusCode != 200 {
		log.Printf("[WA Sync:%s] /chat/%s/messages non-200: %d", tenantID, jid, resp.StatusCode)
		return
	}

	var msgData struct {
		Results struct {
			Data []struct {
				ID        string `json:"id"`
				Content   string `json:"content"`
				Timestamp string `json:"timestamp"`
				IsFromMe  bool   `json:"is_from_me"`
				Type      string `json:"type"`
				URL       string `json:"url"`
				Image     string `json:"image"`
				Video     string `json:"video"`
			} `json:"data"`
		} `json:"results"`
	}
	if err := json.NewDecoder(resp.Body).Decode(&msgData); err != nil {
		log.Printf("[WA Sync:%s] decode error for %s: %v", tenantID, jid, err)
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

		mediaURL := m.URL
		if mediaURL == "" {
			if m.Image != "" {
				mediaURL = m.Image
			} else if m.Video != "" {
				mediaURL = m.Video
			}
		}
		if mediaURL != "" && !strings.HasPrefix(mediaURL, "http") {
			mediaURL = gowaPublicURL + "/" + strings.TrimPrefix(mediaURL, "/")
		}

		msgType := "TEXT"
		mType := strings.ToUpper(m.Type)
		if mType == "IMAGE_MESSAGE" || m.Image != "" {
			msgType = "IMAGE"
		} else if mType == "VIDEO_MESSAGE" || m.Video != "" {
			msgType = "VIDEO"
		}

		msgs = append(msgs, broker.HistoricalMessage{
			ExternalID: m.ID,
			Direction:  dir,
			Content:    m.Content,
			Timestamp:  t,
			MsgType:    msgType,
			MediaURL:   mediaURL,
		})
	}

	contactID := strings.Split(jid, "@")[0]
	if name == "" {
		name = contactID
	}

	if err := broker.InsertHistoricalSync(tenantID, channelID, contactID, name, avatar, msgs); err != nil {
		log.Printf("[WA Sync:%s] InsertHistory error for %s: %v", tenantID, jid, err)
	}
}

// setSyncStatus records the current sync state on the channel's config so the
// /status poll doesn't re-trigger an in-flight sync, and so the UI can show
// "Syncing..." vs "Synced".
func setSyncStatus(channelID, status string) {
	if channelID == "" {
		return
	}
	now := time.Now().UTC().Format(time.RFC3339)
	_, err := database.DB.Exec(
		`UPDATE public.channels
		 SET config = jsonb_set(jsonb_set(config, '{sync_status}', to_jsonb($1::text)), '{sync_updated_at}', to_jsonb($2::text))
		 WHERE id=$3`,
		status, now, channelID,
	)
	if err != nil {
		log.Printf("[WA Sync] setSyncStatus(%s, %s) error: %v", channelID, status, err)
	}
}

// FetchPushName calls GoWA's /user/info to get the contact's WhatsApp profile name
func FetchPushName(client *http.Client, deviceID, phone string) string {
	req, _ := http.NewRequest("GET", gowaBaseURL+"/user/info?phone="+url.QueryEscape(phone), nil)
	req.Header.Set("X-Device-Id", deviceID)

	resp, err := client.Do(req)
	if err != nil {
		return ""
	}
	defer resp.Body.Close()

	if resp.StatusCode != 200 {
		return ""
	}

	var data struct {
		Results struct {
			Data []struct {
				Name         string `json:"name"`
				VerifiedName string `json:"verified_name"`
			} `json:"data"`
		} `json:"results"`
	}
	if err := json.NewDecoder(resp.Body).Decode(&data); err != nil || len(data.Results.Data) == 0 {
		return ""
	}

	info := data.Results.Data[0]
	if info.VerifiedName != "" {
		return info.VerifiedName
	}
	return info.Name
}

// FetchAvatar calls GoWA's /user/avatar to get the profile picture URL
func FetchAvatar(client *http.Client, deviceID, phone string) string {
	req, _ := http.NewRequest("GET", gowaBaseURL+"/user/avatar?phone="+url.QueryEscape(phone), nil)
	req.Header.Set("X-Device-Id", deviceID)

	resp, err := client.Do(req)
	if err != nil {
		return ""
	}
	defer resp.Body.Close()

	if resp.StatusCode != 200 {
		return ""
	}

	var data struct {
		Results struct {
			URL string `json:"url"`
		} `json:"results"`
	}
	if err := json.NewDecoder(resp.Body).Decode(&data); err != nil {
		return ""
	}

	return data.Results.URL
}

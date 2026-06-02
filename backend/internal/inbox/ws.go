package inbox

import (
	"log"
	"net/http"

	"github.com/gin-gonic/gin"
	"github.com/gorilla/websocket"

	"github.com/bimamaulanaaa/WHY/backend/internal/auth"
	"github.com/bimamaulanaaa/WHY/backend/internal/database"
)

var upgrader = websocket.Upgrader{
	CheckOrigin: func(r *http.Request) bool {
		return auth.IsAllowedOrigin(r.Header.Get("Origin"))
	},
}

func (h *Handler) HandleWebSocket(c *gin.Context) {
	tenantID := c.GetString("tenant_id")
	if tenantID == "" {
		c.JSON(http.StatusUnauthorized, gin.H{"error": "Missing tenant_id"})
		return
	}

	ws, err := upgrader.Upgrade(c.Writer, c.Request, nil)
	if err != nil {
		log.Printf("WebSocket upgrade failed: %v", err)
		return
	}
	defer ws.Close()

	// Subscribe to Redis pubsub for this tenant
	channel := "ws_broadcast_" + tenantID
	pubsub := database.Redis.Subscribe(database.Ctx, channel)
	defer pubsub.Close()
	defer pubsub.Unsubscribe(database.Ctx, channel)

	log.Printf("Client connected to WS for tenant %s", tenantID)

	// Read from Redis and Push to WS Client
	go func() {
		ch := pubsub.Channel()
		for msg := range ch {
			if err := ws.WriteMessage(websocket.TextMessage, []byte(msg.Payload)); err != nil {
				log.Println("Write error:", err)
				break
			}
		}
	}()

	// Keep connection alive, listen for ping from client
	for {
		_, _, err := ws.ReadMessage()
		if err != nil {
			break
		}
	}
}

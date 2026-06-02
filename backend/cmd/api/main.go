package main

import (
	"log"
	"net/http"
	"os"

	"github.com/gin-contrib/cors"
	"github.com/gin-gonic/gin"
	"github.com/joho/godotenv"

	"github.com/bimamaulanaaa/WHY/backend/internal/agents"
	"github.com/bimamaulanaaa/WHY/backend/internal/auth"
	"github.com/bimamaulanaaa/WHY/backend/internal/broker"
	"github.com/bimamaulanaaa/WHY/backend/internal/dashboard"
	"github.com/bimamaulanaaa/WHY/backend/internal/database"
	"github.com/bimamaulanaaa/WHY/backend/internal/gateway_wa"
	"github.com/bimamaulanaaa/WHY/backend/internal/inbox"
	"github.com/bimamaulanaaa/WHY/backend/internal/tenant"
)

func main() {
	_ = godotenv.Load()

	// Initialize Database and Redis
	if err := database.InitDB(); err != nil {
		log.Fatalf("Failed to initialize database: %v", err)
	}
	defer database.CloseDB()

	if err := database.InitRedis(); err != nil {
		log.Fatalf("Failed to initialize Redis: %v", err)
	}

	// Setup Router
	r := gin.Default()
	
	// CORS setup - AllowOrigins wildcard + AllowCredentials is invalid per spec
	// Use AllowAllOrigins instead (no credentials cookie sharing, but auth is token-based anyway)
	r.Use(cors.New(cors.Config{
		AllowAllOrigins:  true,
		AllowMethods:     []string{"GET", "POST", "PUT", "PATCH", "DELETE", "HEAD", "OPTIONS"},
		AllowHeaders:     []string{"Origin", "Content-Length", "Content-Type", "Authorization", "X-Device-Id"},
		AllowCredentials: false,
	}))

	r.GET("/health", func(c *gin.Context) {
		c.JSON(http.StatusOK, gin.H{"status": "ok"})
	})

	// Routes
	authHandler := auth.NewHandler()
	authGroup := r.Group("/auth")
	{
		authGroup.POST("/register", authHandler.Register)
		authGroup.POST("/login", authHandler.Login)
		authGroup.GET("/me", auth.Middleware(), authHandler.Me)
	}

	tenantHandler := tenant.NewHandler()
	tenantGroup := r.Group("/tenants").Use(auth.Middleware())
	{
		tenantGroup.GET("/", tenantHandler.List)
		tenantGroup.PUT("/channels/:id/agent", tenantHandler.AssignAgent)
	}

	agentsHandler := agents.NewHandler()
	agentsGroup := r.Group("/agents").Use(auth.Middleware())
	{
		agentsGroup.GET("/", agentsHandler.List)
		agentsGroup.POST("/", agentsHandler.Create)
		agentsGroup.PUT("/:id", agentsHandler.Update)
		agentsGroup.DELETE("/:id", agentsHandler.Delete)
	}



	waHandler := gateway_wa.NewHandler()
	broker.SendOutboundWA = gateway_wa.SendMessage

	waGroup := r.Group("/channels/whatsapp").Use(auth.Middleware())
	{
		waGroup.GET("/qr", waHandler.GetQR)
		waGroup.GET("/status", waHandler.GetStatus)
		waGroup.POST("/disconnect", waHandler.Disconnect)
	}

	// Webhooks (no auth middleware needed, verified separately)
	r.POST("/webhooks/whatsapp-unofficial", waHandler.HandleWebhook)
	r.POST("/webhooks/wa-unofficial", waHandler.HandleWebhook) // legacy alias

	inboxHandler := inbox.NewHandler()
	inboxGroup := r.Group("/conversations").Use(auth.Middleware())
	{
		inboxGroup.GET("", inboxHandler.ListConversations)    // /conversations
		inboxGroup.GET("/", inboxHandler.ListConversations)   // /conversations/
		inboxGroup.GET("/:id", inboxHandler.GetConversation)
		inboxGroup.POST("/:id/messages", inboxHandler.SendMessage)
	}

	// WebSocket
	r.GET("/ws", auth.WsMiddleware(), inboxHandler.HandleWebSocket)

	dashHandler := dashboard.NewHandler()
	r.GET("/dashboard/stats", auth.Middleware(), dashHandler.GetStats)

	port := os.Getenv("PORT")
	if port == "" {
		port = "3000"
	}

	log.Printf("Starting server on port %s", port)
	if err := r.Run(":" + port); err != nil {
		log.Fatalf("Failed to run server: %v", err)
	}
}

package main

import (
	"context"
	"errors"
	"log"
	"net/http"
	"os"
	"os/signal"
	"syscall"
	"time"

	"github.com/gin-contrib/cors"
	"github.com/gin-gonic/gin"
	"github.com/joho/godotenv"

	"github.com/bimamaulanaaa/WHY/backend/internal/agents"
	"github.com/bimamaulanaaa/WHY/backend/internal/auth"
	"github.com/bimamaulanaaa/WHY/backend/internal/billing"
	"github.com/bimamaulanaaa/WHY/backend/internal/broker"
	"github.com/bimamaulanaaa/WHY/backend/internal/dashboard"
	"github.com/bimamaulanaaa/WHY/backend/internal/database"
	"github.com/bimamaulanaaa/WHY/backend/internal/firebase"
	"github.com/bimamaulanaaa/WHY/backend/internal/gateway_wa"
	"github.com/bimamaulanaaa/WHY/backend/internal/images"
	"github.com/bimamaulanaaa/WHY/backend/internal/inbox"
	"github.com/bimamaulanaaa/WHY/backend/internal/integrations"
	"github.com/bimamaulanaaa/WHY/backend/internal/knowledge"
	"github.com/bimamaulanaaa/WHY/backend/internal/llm"
	"github.com/bimamaulanaaa/WHY/backend/internal/metrics"
	"github.com/bimamaulanaaa/WHY/backend/internal/tenant"
)

func main() {
	_ = godotenv.Load()

	// Build the LLM provider chain now, so a bad LLM_CHAIN or a missing key
	// shows in the boot log rather than on the first customer message.
	llm.DefaultChain()

	// Initialize Database and Redis
	if err := database.InitDB(); err != nil {
		log.Fatalf("Failed to initialize database: %v", err)
	}
	defer database.CloseDB()

	if err := database.InitRedis(); err != nil {
		log.Fatalf("Failed to initialize Redis: %v", err)
	}

	// Firebase Auth handles register/login/verify/reset on the client side;
	// this initialises the Admin SDK so the middleware can verify the ID
	// tokens the client sends on every request.
	firebase.Init()

	// Setup Router
	r := gin.Default()
	// Ahead of every other middleware but gin's own logger and recovery, so
	// the request metrics see every request, preflights CORS answers itself
	// and 404s included. /metrics is NOT on this router: it has a listener of
	// its own (metrics.StartServer below).
	r.Use(metrics.GinMiddleware())

	// CORS — explicit allowlist driven by ALLOWED_ORIGINS env var.
	r.Use(cors.New(cors.Config{
		AllowOrigins:     auth.AllowedOrigins(),
		AllowMethods:     []string{"GET", "POST", "PUT", "PATCH", "DELETE", "HEAD", "OPTIONS"},
		AllowHeaders:     []string{"Origin", "Content-Length", "Content-Type", "Authorization", "X-Device-Id"},
		AllowCredentials: false,
	}))

	// Ensure uploads directory exists
	if _, err := os.Stat("./uploads"); os.IsNotExist(err) {
		os.Mkdir("./uploads", 0755)
	}
	r.Static("/uploads", "./uploads")

	r.GET("/health", func(c *gin.Context) {
		c.JSON(http.StatusOK, gin.H{"status": "ok"})
	})

	// Routes
	// /auth/register, /login, /google — GONE. Firebase Auth handles account
	// creation, verification, password reset, and Google sign-in entirely on
	// the client. The backend only needs /auth/me for the app to fetch the
	// caller's profile + workspace after Firebase confirms them.
	authHandler := auth.NewHandler()
	authGroup := r.Group("/auth")
	{
		authGroup.GET("/me", auth.Middleware(), authHandler.Me)
		authGroup.PATCH("/me", auth.Middleware(), authHandler.UpdateMe)
	}

	tenantHandler := tenant.NewHandler()
	tenantGroup := r.Group("/tenants").Use(auth.Middleware())
	{
		tenantGroup.GET("/", tenantHandler.List)
		tenantGroup.PUT("/channels/:id/agent", tenantHandler.AssignAgent)
		tenantGroup.PUT("/channels/:id/orchestration", tenantHandler.ToggleOrchestration)
		tenantGroup.GET("/channels/:id/config", tenantHandler.GetChannel)
		tenantGroup.PUT("/channels/:id/config", tenantHandler.UpdateConfig)

		// Workspace-level settings (edited from the /settings page).
		tenantGroup.PATCH("/current", tenantHandler.UpdateWorkspace)
		tenantGroup.POST("/current/wipe", tenantHandler.WipeWorkspace)
		tenantGroup.DELETE("/current", tenantHandler.DeleteWorkspace)
	}

	agentsHandler := agents.NewHandler()
	agentsGroup := r.Group("/agents").Use(auth.Middleware())
	{
		agentsGroup.GET("/", agentsHandler.List)
		agentsGroup.POST("/", agentsHandler.Create)
		agentsGroup.POST("/wizard/chat", agentsHandler.WizardChat)
		agentsGroup.POST("/wizard/parse", agentsHandler.WizardParse)
		agentsGroup.PUT("/:id", agentsHandler.Update)
		agentsGroup.DELETE("/:id", agentsHandler.Delete)
		agentsGroup.GET("/:id/integrations", agentsHandler.ListIntegrations)
		agentsGroup.POST("/:id/integrations", agentsHandler.CreateIntegration)
		agentsGroup.DELETE("/:id/integrations/:integrationId", agentsHandler.DeleteIntegration)


		knowledgeHandler := knowledge.NewHandler()
		agentsGroup.POST("/:id/documents", knowledgeHandler.UploadDocument)
		agentsGroup.POST("/:id/documents/url", knowledgeHandler.AddWebsite)
		agentsGroup.GET("/:id/documents", knowledgeHandler.ListDocuments)
		agentsGroup.DELETE("/:id/documents/:docId", knowledgeHandler.DeleteDocument)

		imagesHandler := images.NewHandler()
		agentsGroup.POST("/:id/images", imagesHandler.UploadImage)
		agentsGroup.GET("/:id/images", imagesHandler.ListImages)
		agentsGroup.DELETE("/:id/images/:imageId", imagesHandler.DeleteImage)
	}



	waHandler := gateway_wa.NewHandler()
	broker.SendOutboundWA = gateway_wa.SendMessage

	waGroup := r.Group("/channels/whatsapp").Use(auth.Middleware())
	{
		waGroup.GET("/qr", waHandler.GetQR)
		waGroup.GET("/status", waHandler.GetStatus)
		waGroup.GET("/contacts", waHandler.GetContacts)
		waGroup.POST("/disconnect", waHandler.Disconnect)
		waGroup.POST("/resync", waHandler.Resync)
	}

	// Webhooks (no auth middleware needed, verified separately)
	r.POST("/webhooks/whatsapp-unofficial", waHandler.HandleWebhook)
	r.POST("/webhooks/wa-unofficial", waHandler.HandleWebhook) // legacy alias

	// Billing — plans are public, subscription/checkout require auth, and the
	// iPaymu notify webhook is public (verified via reference_id + iPaymu's
	// own signature header once we ship prod).
	billingHandler := billing.NewHandler()
	r.GET("/billing/plans", billingHandler.ListPlans)
	r.POST("/webhooks/ipaymu/notify", billingHandler.Notify)
	billingGroup := r.Group("/billing").Use(auth.Middleware())
	{
		billingGroup.GET("/subscription", billingHandler.CurrentSubscription)
		billingGroup.POST("/checkout", billingHandler.Checkout)
	}

	// Google OAuth for Workspace integrations (Gmail / Sheets / Docs).
	// start/status/disconnect are authenticated; /callback is hit by Google's
	// redirect with only the signed `state` to bind it to a tenant.
	gIntHandler := integrations.NewHandler()
	r.GET("/api/integrations/oauth/google/callback", gIntHandler.Callback)
	intGroup := r.Group("/api/integrations/oauth/google").Use(auth.Middleware())
	{
		intGroup.POST("/start", gIntHandler.Start)
		intGroup.GET("/status", gIntHandler.Status)
		intGroup.DELETE("/disconnect", gIntHandler.Disconnect)
	}
	driveGroup := r.Group("/api/integrations/google/drive").Use(auth.Middleware())
	{
		driveGroup.GET("/spreadsheets", gIntHandler.ListSpreadsheets)
		driveGroup.GET("/documents", gIntHandler.ListDocuments)
	}

	inboxHandler := inbox.NewHandler()
	inboxGroup := r.Group("/conversations").Use(auth.Middleware())
	{
		inboxGroup.GET("", inboxHandler.ListConversations)
		inboxGroup.GET("/", inboxHandler.ListConversations)
		inboxGroup.POST("/start", inboxHandler.StartConversation)
		inboxGroup.POST("/upload", inboxHandler.UploadFile)
		inboxGroup.GET("/:id", inboxHandler.GetConversation)
		inboxGroup.PATCH("/:id", inboxHandler.UpdateConversation)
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

	// Graceful shutdown: catch SIGTERM/SIGINT, stop accepting new requests,
	// drain in-flight HTTP requests, then flush any pending debounced AI
	// replies so customers don't get stranded mid-conversation.
	srv := &http.Server{
		Addr:    ":" + port,
		Handler: r,
	}

	serverErr := make(chan error, 1)
	go func() {
		log.Printf("Starting server on port %s", port)
		if err := srv.ListenAndServe(); err != nil && !errors.Is(err, http.ErrServerClosed) {
			serverErr <- err
		}
	}()

	// Prometheus metrics on their own port (METRICS_ADDR, default :9091),
	// reachable only over the compose network.
	metricsSrv := metrics.StartServer()

	// WhatsApp connection and tenant gauges, refreshed in the background
	// every minute so a scrape never waits on GoWA or the database. It runs
	// its first pass on its own goroutine, so a slow GoWA cannot hold up boot.
	stateCtx, stopState := context.WithCancel(context.Background())
	defer stopState()
	go metrics.RunStateRefresher(stateCtx, time.Minute, metrics.StateSource{
		WADevices: gateway_wa.CountDevices,
		Tenants:   tenant.Count,
	})

	stop := make(chan os.Signal, 1)
	signal.Notify(stop, syscall.SIGINT, syscall.SIGTERM)

	select {
	case err := <-serverErr:
		log.Fatalf("Failed to run server: %v", err)
	case sig := <-stop:
		log.Printf("Received %s, shutting down...", sig)
	}

	shutdownCtx, cancel := context.WithTimeout(context.Background(), 25*time.Second)
	defer cancel()

	// Stop accepting new HTTP requests and let in-flight ones finish.
	if err := srv.Shutdown(shutdownCtx); err != nil {
		log.Printf("HTTP shutdown error: %v", err)
	}
	stopState()
	if err := metricsSrv.Shutdown(shutdownCtx); err != nil {
		log.Printf("Metrics server shutdown error: %v", err)
	}

	// Fire any AI replies whose debounce window hadn't elapsed yet. Run with
	// a separate budget so a slow LLM call doesn't extend the HTTP drain.
	flushDone := make(chan struct{})
	go func() {
		broker.FlushPending()
		close(flushDone)
	}()
	select {
	case <-flushDone:
		log.Printf("Pending AI replies flushed")
	case <-time.After(20 * time.Second):
		log.Printf("Flush timed out; some pending replies may have been dropped")
	}

	log.Printf("Shutdown complete")
}

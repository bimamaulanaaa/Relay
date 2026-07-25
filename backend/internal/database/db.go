package database

import (
	"context"
	"fmt"
	"log"
	"os"
	"time"

	"github.com/jmoiron/sqlx"
	_ "github.com/lib/pq"
	"github.com/redis/go-redis/v9"
)

var (
	DB    *sqlx.DB
	Redis *redis.Client
	Ctx   = context.Background()
)

// InitDB connects to PostgreSQL
func InitDB() error {
	dsn := os.Getenv("DATABASE_URL")
	if dsn == "" {
		return fmt.Errorf("DATABASE_URL is not set")
	}

	var err error
	DB, err = sqlx.Connect("postgres", dsn)
	if err != nil {
		return fmt.Errorf("error connecting to db: %w", err)
	}

	// Bound the pool so a traffic spike can't open unlimited connections and
	// blow past Postgres's max_connections (default 100) — once that's hit
	// Postgres refuses EVERYONE, turning a busy moment into a full outage.
	// Requests briefly queue for a connection instead of storming the DB.
	DB.SetMaxOpenConns(20)
	DB.SetMaxIdleConns(5)
	DB.SetConnMaxLifetime(30 * time.Minute)
	DB.SetConnMaxIdleTime(5 * time.Minute)

	// Wait for DB to be ready (Docker compose startup)
	for i := 0; i < 5; i++ {
		if err = DB.Ping(); err == nil {
			break
		}
		log.Println("Waiting for PostgreSQL to start...")
		time.Sleep(2 * time.Second)
	}

	if err != nil {
		return fmt.Errorf("error pinging db: %w", err)
	}

	log.Println("Connected to PostgreSQL")

	// Ensure public schema exists
	if err := InitializePublicSchema(); err != nil {
		return fmt.Errorf("failed to init public schema: %w", err)
	}

	// Apply additive migrations to every existing tenant schema.
	if err := MigrateTenantSchemas(); err != nil {
		log.Printf("tenant schema migration warning: %v", err)
	}

	return nil
}

func CloseDB() {
	if DB != nil {
		DB.Close()
	}
}

// InitRedis connects to Redis
func InitRedis() error {
	url := os.Getenv("REDIS_URL")
	if url == "" {
		return fmt.Errorf("REDIS_URL is not set")
	}

	opts, err := redis.ParseURL(url)
	if err != nil {
		return fmt.Errorf("invalid redis url: %w", err)
	}

	Redis = redis.NewClient(opts)

	for i := 0; i < 5; i++ {
		_, err := Redis.Ping(Ctx).Result()
		if err == nil {
			break
		}
		log.Println("Waiting for Redis to start...")
		time.Sleep(2 * time.Second)
	}

	if err != nil {
		return fmt.Errorf("error pinging redis: %w", err)
	}

	log.Println("Connected to Redis")
	return nil
}

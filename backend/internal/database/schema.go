package database

import (
	"fmt"
	"log"
	"regexp"
	"strings"
)

// tenantIDPattern matches lowercase UUIDs (8-4-4-4-12 hex). FormatTenantSchema
// rejects anything else so a malformed tenant_id can never become part of a
// dynamically built SQL statement.
var tenantIDPattern = regexp.MustCompile(`^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$`)

// InitializePublicSchema creates the base tables if they don't exist
func InitializePublicSchema() error {
	schema := `
	CREATE EXTENSION IF NOT EXISTS vector;

	CREATE TABLE IF NOT EXISTS public.tenants (
		id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
		name VARCHAR(255) NOT NULL,
		slug VARCHAR(255) UNIQUE NOT NULL,
		created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP,
		updated_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
	);

	CREATE TABLE IF NOT EXISTS public.users (
		id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
		tenant_id UUID REFERENCES public.tenants(id) ON DELETE CASCADE,
		name VARCHAR(255) NOT NULL,
		email VARCHAR(255) UNIQUE NOT NULL,
		password_hash VARCHAR(255),
		role VARCHAR(50) DEFAULT 'AGENT',
		provider VARCHAR(50) DEFAULT 'local',
		provider_id VARCHAR(255),
		avatar_url TEXT,
		created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP,
		updated_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
	);

	ALTER TABLE public.users ALTER COLUMN password_hash DROP NOT NULL;
	ALTER TABLE public.users ADD COLUMN IF NOT EXISTS provider VARCHAR(50) DEFAULT 'local';
	ALTER TABLE public.users ADD COLUMN IF NOT EXISTS provider_id VARCHAR(255);
	ALTER TABLE public.users ADD COLUMN IF NOT EXISTS avatar_url TEXT;
	-- firebase_uid links a public.users row to a Firebase Auth account. The
	-- auth middleware verifies the caller's Firebase ID token and looks up
	-- the DB user by this column; on first sign-in the middleware auto-
	-- provisions the row + tenant. Partial unique index because legacy rows
	-- (pre-Firebase) may still have NULL here.
	ALTER TABLE public.users ADD COLUMN IF NOT EXISTS firebase_uid VARCHAR(128);
	CREATE UNIQUE INDEX IF NOT EXISTS users_firebase_uid_key ON public.users(firebase_uid) WHERE firebase_uid IS NOT NULL;

	-- Workspace-level preferences editable from Settings. Language is what the
	-- AI agents default to when replying; timezone drives working-hours logic
	-- and daily-digest scheduling later on.
	ALTER TABLE public.tenants ADD COLUMN IF NOT EXISTS language VARCHAR(32) DEFAULT 'en';
	ALTER TABLE public.tenants ADD COLUMN IF NOT EXISTS timezone VARCHAR(64) DEFAULT 'Asia/Jakarta';

	CREATE TABLE IF NOT EXISTS public.channels (
		id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
		tenant_id UUID REFERENCES public.tenants(id) ON DELETE CASCADE,
		name VARCHAR(255) NOT NULL,
		type VARCHAR(50) NOT NULL,
		status VARCHAR(50) DEFAULT 'DISCONNECTED',
		config JSONB DEFAULT '{}',
		ai_agent_id UUID,
		orchestration_mode BOOLEAN DEFAULT false,
		created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
	);

	CREATE UNIQUE INDEX IF NOT EXISTS channels_tenant_device_unique ON public.channels (tenant_id, type, (config->>'device_id'));

	-- One row per tenant. The absence of a row means the tenant is on the
	-- free "starter" plan by default (see internal/billing.CurrentPlan). We
	-- only INSERT when they successfully pay for the first time. On plan
	-- downgrade (e.g. Pro→Starter for non-renewal) we DELETE the row rather
	-- than tracking history — retention isn't important here yet.
	CREATE TABLE IF NOT EXISTS public.subscriptions (
		tenant_id UUID PRIMARY KEY REFERENCES public.tenants(id) ON DELETE CASCADE,
		plan VARCHAR(32) NOT NULL,
		status VARCHAR(32) NOT NULL DEFAULT 'active',
		current_period_end TIMESTAMP WITH TIME ZONE NOT NULL,
		ipaymu_transaction_id VARCHAR(128),
		updated_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
	);

	CREATE TABLE IF NOT EXISTS public.oauth_connections (
		id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
		tenant_id UUID NOT NULL REFERENCES public.tenants(id) ON DELETE CASCADE,
		provider VARCHAR(50) NOT NULL,
		account_sub VARCHAR(255) NOT NULL,
		account_email VARCHAR(255) NOT NULL,
		access_token_enc BYTEA NOT NULL,
		refresh_token_enc BYTEA NOT NULL,
		expires_at TIMESTAMP WITH TIME ZONE NOT NULL,
		scopes TEXT[] NOT NULL DEFAULT '{}',
		created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP,
		updated_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP,
		UNIQUE (tenant_id, provider)
	);
	`
	_, err := DB.Exec(schema)
	if err != nil {
		return err
	}

	log.Println("Public schema initialized.")
	return nil
}

// CreateTenantSchema clones a schema template for a new tenant
func CreateTenantSchema(tenantID string) error {
	schemaName := fmt.Sprintf("tenant_%s", tenantID)

	// Clean dashes from uuid to use as schema name
	schemaName = "tenant_" + replaceAllDashes(tenantID)

	tx, err := DB.Begin()
	if err != nil {
		return err
	}
	defer tx.Rollback()

	// 1. Create the schema
	_, err = tx.Exec(fmt.Sprintf("CREATE SCHEMA IF NOT EXISTS %s;", schemaName))
	if err != nil {
		return fmt.Errorf("create schema error: %w", err)
	}

	// 2. Create tables inside the isolated schema
	tables := fmt.Sprintf(`
		CREATE TABLE IF NOT EXISTS %s.conversations (
			id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
			external_id VARCHAR(255) NOT NULL,
			channel_id UUID NOT NULL,
			status VARCHAR(50) DEFAULT 'OPEN',
			contact_id VARCHAR(255) NOT NULL,
			contact_name VARCHAR(255),
			contact_phone VARCHAR(255),
			last_message TEXT,
			last_message_at TIMESTAMP WITH TIME ZONE,
			unread_count INT DEFAULT 0,
			agent_id UUID,
			is_name_manual BOOLEAN DEFAULT false,
			contact_avatar TEXT,
			created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP,
			updated_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP,
			UNIQUE(external_id, channel_id)
		);

		CREATE TABLE IF NOT EXISTS %s.messages (
			id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
			conversation_id UUID NOT NULL REFERENCES %s.conversations(id) ON DELETE CASCADE,
			external_id VARCHAR(255),
			direction VARCHAR(50) NOT NULL,
			msg_type VARCHAR(50) DEFAULT 'TEXT',
			content TEXT NOT NULL,
			media_url TEXT,
			status VARCHAR(50) DEFAULT 'SENT',
			agent_id UUID,
			timestamp TIMESTAMP WITH TIME ZONE,
			created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP,
			UNIQUE(conversation_id, external_id)
		);

		CREATE TABLE IF NOT EXISTS %s.ai_agents (
			id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
			name VARCHAR(255) NOT NULL,
			description TEXT,
			system_prompt TEXT,
			knowledge_base TEXT,
			status BOOLEAN DEFAULT true,
			-- style_examples: JSON array of {"in": "...", "out": "..."} pairs
			-- extracted from an operator's WhatsApp export. When present, the LLM
			-- middleware injects them as few-shot examples so the agent replies
			-- UNUSED: kept so an existing tenant's imported data isn't destroyed.
			style_examples JSONB DEFAULT '[]',
			created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP,
			updated_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
		);

		CREATE TABLE IF NOT EXISTS %s.ai_integrations (
			id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
			agent_id UUID REFERENCES %s.ai_agents(id) ON DELETE CASCADE,
			type VARCHAR(50) NOT NULL,
			name VARCHAR(255) NOT NULL DEFAULT '',
			credentials JSONB DEFAULT '{}',
			config JSONB DEFAULT '{}',
			tool_name VARCHAR(100) DEFAULT '',
			tool_description TEXT DEFAULT '',
			tool_parameters JSONB DEFAULT '{}',
			permissions VARCHAR(50) DEFAULT 'read_only',
			status BOOLEAN DEFAULT true,
			created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
		);

		CREATE TABLE IF NOT EXISTS %s.documents (
			id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
			agent_id UUID REFERENCES %s.ai_agents(id) ON DELETE CASCADE,
			title VARCHAR(255) NOT NULL,
			description TEXT,
			purpose VARCHAR(255),
			file_url TEXT,
			status VARCHAR(50) DEFAULT 'PROCESSING',
			progress INT DEFAULT 0,
			created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
		);

		CREATE TABLE IF NOT EXISTS %s.document_chunks (
			id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
			document_id UUID REFERENCES %s.documents(id) ON DELETE CASCADE,
			content TEXT NOT NULL,
			embedding vector(1536),
			created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
		);

		CREATE TABLE IF NOT EXISTS %s.agent_images (
			id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
			agent_id UUID REFERENCES %s.ai_agents(id) ON DELETE CASCADE,
			file_path TEXT NOT NULL,
			caption TEXT NOT NULL,
			mime_type VARCHAR(64) NOT NULL,
			size_bytes BIGINT NOT NULL,
			created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
		);
		CREATE INDEX IF NOT EXISTS agent_images_agent_id_idx ON %s.agent_images(agent_id);

		-- Dashboard tracking: one row per time the AI handed off to a human.
		-- Powers the AI-handling-rate, escalation count/trend, and top-reasons
		-- panels. agent_id can be NULL (e.g. orchestration router escalation).
		CREATE TABLE IF NOT EXISTS %s.escalations (
			id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
			conversation_id UUID NOT NULL REFERENCES %s.conversations(id) ON DELETE CASCADE,
			agent_id UUID,
			reason TEXT NOT NULL,
			escalated_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
		);
		CREATE INDEX IF NOT EXISTS escalations_conversation_idx ON %s.escalations(conversation_id);
		CREATE INDEX IF NOT EXISTS escalations_time_idx ON %s.escalations(escalated_at);

		-- Dashboard tracking: one row per LLM tool dispatch. Powers the
		-- tool-usage panel. Kept lean — args/output not stored, just the
		-- name + outcome + timing. Don't grow this without a retention plan.
		CREATE TABLE IF NOT EXISTS %s.tool_calls (
			id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
			conversation_id UUID REFERENCES %s.conversations(id) ON DELETE CASCADE,
			tool_name VARCHAR(128) NOT NULL,
			succeeded BOOLEAN NOT NULL DEFAULT true,
			called_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
		);
		CREATE INDEX IF NOT EXISTS tool_calls_time_idx ON %s.tool_calls(called_at);
		CREATE INDEX IF NOT EXISTS tool_calls_name_idx ON %s.tool_calls(tool_name);
	`, schemaName, schemaName, schemaName, schemaName, schemaName, schemaName, schemaName, schemaName, schemaName, schemaName, schemaName, schemaName, schemaName,
		schemaName, schemaName, schemaName, schemaName, schemaName, schemaName, schemaName, schemaName)

	_, err = tx.Exec(tables)
	if err != nil {
		return fmt.Errorf("create tables error: %w", err)
	}

	log.Printf("Tenant schema %s created.", schemaName)
	return tx.Commit()
}

// MigrateTenantSchemas applies additive column changes to every existing
// tenant schema on startup. Idempotent (all ALTERs use IF NOT EXISTS), so
// running on every boot is safe and cheap. Only add ADDITIVE changes here —
// dropping or narrowing a column would need a real migration tool.
func MigrateTenantSchemas() error {
	rows, err := DB.Query("SELECT id::text FROM public.tenants")
	if err != nil {
		return err
	}
	defer rows.Close()

	var tenantIDs []string
	for rows.Next() {
		var id string
		if err := rows.Scan(&id); err != nil {
			return err
		}
		tenantIDs = append(tenantIDs, id)
	}
	if err := rows.Err(); err != nil {
		return err
	}

	for _, tid := range tenantIDs {
		schema := FormatTenantSchema(tid)
		if schema == "" {
			continue
		}
		// One place to list every additive migration. Order-independent
		// because each statement is IF NOT EXISTS.
		stmts := []string{
			fmt.Sprintf(`ALTER TABLE %s.ai_agents ADD COLUMN IF NOT EXISTS style_examples JSONB DEFAULT '[]'`, schema),
		}
		for _, s := range stmts {
			if _, err := DB.Exec(s); err != nil {
				log.Printf("MigrateTenantSchemas: %s failed: %v", schema, err)
			}
		}
	}
	log.Printf("Tenant schemas migrated (%d tenants)", len(tenantIDs))
	return nil
}

func replaceAllDashes(s string) string {
	var result []rune
	for _, c := range s {
		if c != '-' {
			result = append(result, c)
		}
	}
	return string(result)
}

// ValidTenantID reports whether tenantID is a syntactically valid UUID.
func ValidTenantID(tenantID string) bool {
	return tenantIDPattern.MatchString(strings.ToLower(strings.TrimSpace(tenantID)))
}

// FormatTenantSchema returns the per-tenant schema name. It returns "" when
// tenantID is not a valid UUID — every caller must check and refuse the request
// rather than building a query with an empty schema name.
func FormatTenantSchema(tenantID string) string {
	id := strings.ToLower(strings.TrimSpace(tenantID))
	if !tenantIDPattern.MatchString(id) {
		return ""
	}
	return "tenant_" + replaceAllDashes(id)
}

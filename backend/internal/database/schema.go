package database

import (
	"fmt"
	"log"
)

// InitializePublicSchema creates the base tables if they don't exist
func InitializePublicSchema() error {
	schema := `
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
		password_hash VARCHAR(255) NOT NULL,
		role VARCHAR(50) DEFAULT 'AGENT',
		created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP,
		updated_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
	);

	CREATE TABLE IF NOT EXISTS public.channels (
		id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
		tenant_id UUID REFERENCES public.tenants(id) ON DELETE CASCADE,
		name VARCHAR(255) NOT NULL,
		type VARCHAR(50) NOT NULL,
		status VARCHAR(50) DEFAULT 'DISCONNECTED',
		config JSONB DEFAULT '{}',
		ai_agent_id UUID,
		created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
	);

	CREATE UNIQUE INDEX IF NOT EXISTS channels_tenant_device_unique ON public.channels (tenant_id, type, (config->>'device_id'));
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
			created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
		);

		CREATE TABLE IF NOT EXISTS %s.ai_agents (
			id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
			name VARCHAR(255) NOT NULL,
			system_prompt TEXT,
			knowledge_base TEXT,
			status BOOLEAN DEFAULT true,
			created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP,
			updated_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
		);

		CREATE TABLE IF NOT EXISTS %s.ai_integrations (
			id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
			agent_id UUID REFERENCES %s.ai_agents(id) ON DELETE CASCADE,
			type VARCHAR(50) NOT NULL,
			credentials JSONB DEFAULT '{}',
			created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
		);
	`, schemaName, schemaName, schemaName, schemaName, schemaName, schemaName)

	_, err = tx.Exec(tables)
	if err != nil {
		return fmt.Errorf("create tables error: %w", err)
	}

	log.Printf("Tenant schema %s created.", schemaName)
	return tx.Commit()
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

func FormatTenantSchema(tenantID string) string {
	return "tenant_" + replaceAllDashes(tenantID)
}

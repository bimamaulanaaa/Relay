# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## Project

WHY — multi-tenant WhatsApp CRM + AI auto-reply SaaS. WhatsApp connectivity via **unofficial** GoWA (go-whatsapp-web-multidevice, QR pairing). LLM inference via OpenRouter. Document parsing via LlamaCloud (LlamaParse). Embeddings via OpenRouter's OpenAI-compatible endpoint stored in pgvector.

## Running & developing

The whole stack is containerized. There is no Makefile.

```bash
# First-time setup: create .env from .env.example and fill in real secrets.
# Every secret in .env.example is REQUIRED — compose will refuse to start without them.
cp .env.example .env

# Build & start everything (postgres, redis, gowa, api, web)
docker-compose up -d --build

# Tail logs for a single service
docker-compose logs -f api
docker-compose logs -f gowa

# Rebuild after Go code change (the api container does NOT hot-reload)
docker-compose up -d --build api

# Frontend hot-reloads via the bind mount in docker-compose.yml — just save files.
```

Ports (host):
- `8081` — Next.js frontend (`http://localhost:8081`)
- `3000` — Go API
- `3001` — GoWA admin (do not expose to public internet)

Postgres and Redis intentionally have **no host port binding** because the maintainer runs native installs of both on 5432/6379. Reach them via the docker network only.

### Running outside docker

The frontend can also run locally:
```bash
cd frontend && npm install && npm run dev   # listens on :3000 — collides with the API; override with -p
npm run lint                                # next lint
```

The Go API needs postgres+redis+gowa reachable; easiest is `docker-compose up -d postgres redis gowa` then run `go run ./cmd/api` with `DATABASE_URL`/`REDIS_URL`/`GOWA_BASE_URL` pointed at `localhost`. There is no test suite at the moment.

## Architecture

### Backend layout (`backend/internal/`)
- `auth/` — JWT issuance & middleware, Google OAuth, CORS origin allowlist, login/register rate limiting. WebSocket handshake uses `auth.WsMiddleware()`.
- `tenant/` — workspace listing, channel→agent assignment, channel config (test mode, allowed numbers, excluded numbers, fallback number, orchestration toggle).
- `agents/` — CRUD for AI agents and their `ai_integrations` (HTTP tools the LLM can call).
- `knowledge/` — document upload → LlamaParse → chunk → embed via OpenRouter `text-embedding-3-small` → store in pgvector (`document_chunks.embedding vector(1536)`). Async processing kicked off with `go processDocument(...)` after upload returns.
- `gateway_wa/` — wraps GoWA REST. Exposes QR/status/disconnect/resync, receives GoWA webhooks at `/webhooks/whatsapp-unofficial`, HMAC-verifies bodies against `WHATSAPP_WEBHOOK_SECRET` (rejects when unset). Implements `SendMessage`, which `broker` calls via the `broker.SendOutboundWA` function variable wired in `main.go`.
- `settings/` — scaffolding for the **official** WhatsApp Business API channel config (separate from GoWA). Upserts `public.channels` keyed on `(tenant_id, type)`, not `(tenant_id, device_id)` — don't conflate the two uniqueness patterns when editing.
- `broker/` — **the heart of AI replies.** Normalizes inbound webhooks into `UnifiedMessage`, routes them to the right tenant/channel by `device_id` (with a phone-number fallback), persists the conversation/message, publishes a Redis pubsub event for the inbox websocket, then schedules an LLM reply through a per-conversation debouncer.
- `inbox/` — REST for conversations + websocket. WS fans Redis pubsub `ws_broadcast_<tenant_id>` events out to connected clients.
- `dashboard/` — aggregate stats.
- `database/` — `InitDB`, `InitRedis`, `InitializePublicSchema` (also installs the `vector` extension), `CreateTenantSchema(tenantID)`, `FormatTenantSchema(tenantID)`.

### Multi-tenant isolation
- **Schema-per-tenant.** `public` holds the tenant registry, users, and channels. Each tenant gets `tenant_<uuid-with-dashes-removed>` with its own `conversations`, `messages`, `ai_agents`, `ai_integrations`, `documents`, `document_chunks`.
- `FormatTenantSchema` rejects anything that isn't a lowercase UUID — it returns `""`. **Every handler must check the empty string and fail closed before concatenating the schema into SQL.** Schema names are interpolated into queries (not parameterized — they're identifiers, not values), so this regex is the only thing standing between a malformed tenant_id and SQL injection. See `SECURITY_AUDIT.md` H1.
- Treat schema isolation as defense-in-depth, not the primary access check. Many queries currently do `WHERE id=$1` only; new code should add an explicit tenant/owner predicate (SECURITY_AUDIT.md H2).

### How an inbound WhatsApp message becomes an AI reply

This is the hot path — read [broker/broker.go](backend/internal/broker/broker.go) end-to-end before editing.

1. GoWA POSTs to `/webhooks/whatsapp-unofficial` → `gateway_wa.HandleWebhook` verifies the `X-Hub-Signature-256` HMAC.
2. Webhook handler builds a `broker.UnifiedMessage` and calls `broker.ProcessInboundMessage`.
3. Channel routing: by `(tenant_id, device_id)` if both known; else by `device_id`; else by phone fallback; else first connected channel of that type (legacy single-tenant).
4. The channel's `config` JSONB may contain `excluded_numbers` (drop the message), `test_mode` + `allowed_numbers` (still store, but don't trigger AI for non-allowlisted senders), and `fallback_number` (human escalation target).
5. Conversation + message rows are upserted in the tenant's schema. A `new_message` event is published to Redis `ws_broadcast_<tenant_id>`.
6. AI reply is **debounced per `conversation_id`** via `aiReplyDebouncer.Schedule(...)` with `AI_DEBOUNCE_SECONDS` (default 8s) so a flurry of customer messages collapses into one LLM call. When the timer fires, `fetchInboundBatch` rebuilds the user text from every INBOUND message that arrived after the last OUTBOUND — never trust the original `msg.Content` at fire time.
7. Two modes branch from here:
   - **Single agent** (`channel.ai_agent_id` set, orchestration off) → `processAIAutoReply` runs RAG retrieval against the agent's docs, builds the tool list from `ai_integrations`, calls the LLM, and loops up to 5 iterations handling tool calls via `executeHTTPTool`.
   - **Orchestration** (`channel.orchestration_mode = true`) → `processOrchestration` first asks a "router" LLM to pick a specialist by name from all the tenant's active agents, then runs `executeSpecialistAgent` which has access to an `ask_other_agent` tool (recursion depth ≤ 2) so specialists can delegate sub-questions.
8. Reply ⇒ `SendOutboundWA(phone, text, mediaURL, deviceID)` — this is `gateway_wa.SendMessage` bound to the broker via the `broker.SendOutboundWA` variable in `main.go`. The outbound message is stored as a new OUTBOUND row, the conversation's `last_message` is bumped, and another `new_message` event is published.

### Low-confidence fallback
The LLM is instructed in `llm/client.go` to reply with the literal string `LOW_CONFIDENCE_FALLBACK` when it can't answer from the knowledge base or the customer asks for a human. The broker traps that sentinel and calls `escalateToHuman`, which sends a templated alert to the channel's configured `fallback_number` via WhatsApp. The router prompt (orchestration mode) explicitly **disables** this instruction — routers must always pick an agent.

### HTTP tools for AI agents (`executeHTTPTool`)
`ai_integrations` rows describe a single HTTP endpoint the LLM can invoke as a function-calling tool. Templating rules to keep in mind when editing:
- `config.url` and `config.body_template` may contain `{{name}}` placeholders. They are filled from LLM-provided arguments; consumed keys are stripped so they don't also leak into the JSON body or query string.
- Remaining args become a JSON body on POST/PUT/PATCH, or URL-escaped query params on GET/DELETE. Don't change to plain string concat — the escaping is deliberate to block prompt-injection-driven URL tampering.
- `config.body_transform = "gmail_send"` is a special-case encoder that wraps `to`/`subject`/`body` into a base64-encoded RFC 2822 message for the Gmail API.
- Credentials live in `ai_integrations.credentials` (`auth_type`: `bearer` / `api_key` / `basic`). Response is truncated to 2000 chars before returning to the LLM.

### Frontend (`frontend/src/`)
Next.js 14 App Router. Pages: `/login`, `/register`, `/onboarding`, `/dashboard`, `/inbox`, `/agents`, `/channels`. State is mostly per-page hooks + the `socket.io-client` import (though the WS server is a plain `gorilla/websocket` upgrade — the client uses native `WebSocket` for the inbox stream, not socket.io). Auth token is stored in `localStorage` and shipped as a query param to the WS endpoint — see SECURITY_AUDIT.md C3/C4 before relying on this.

## Security posture

`SECURITY_AUDIT.md` at the repo root enumerates known critical and high issues — read it before adding routes, changing auth, or exposing anything to the public internet. The big ones still relevant when editing:
- Webhook HMAC verification depends on `WHATSAPP_WEBHOOK_SECRET` matching what GoWA sends — keep both sides in sync, never log the raw body.
- The `vector` extension must exist before tenant schemas are created (handled in `InitializePublicSchema`).
- Don't introduce endpoints that take `tenant_id` from URL/body — always derive it from the verified JWT claim.

## Key environment variables

See `.env.example` for the full list. Notable knobs:
- `AI_DEBOUNCE_SECONDS` — debounce window before the AI replies; `0` disables batching.
- `OPENROUTER_API_KEY` — used for **both** chat completions (in `llm/client.go`) and embeddings (in `knowledge/handler.go`). Without it RAG silently degrades to no-retrieval.
- `LLAMACLOUD_API_KEY` — required for document ingest (PDF/DOCX/etc parsing).
- `ALLOWED_ORIGINS` — comma-separated; consulted by CORS middleware and the WS origin check.
- `GOWA_BASE_URL` — points the API at the GoWA REST endpoint; defaults to `http://gowa:3000` (the docker network hostname).
- `GOOGLE_CLIENT_ID` — Google OAuth client ID. Reused for both the GIS Sign-in flow in `auth/google.go` and the workspace API OAuth 2.0 flow in `integrations/google.go`.
- `GOOGLE_CLIENT_SECRET` — server-only secret for the OAuth 2.0 authorization-code exchange. **New for the workspace integrations feature.** Sign-in (ID-token verification) doesn't need this; Gmail/Sheets/Docs do.
- `GOOGLE_OAUTH_REDIRECT_URL` — where Google redirects back after consent. Must match a redirect URI registered on the OAuth client. Defaults to `http://localhost:3000/api/integrations/oauth/google/callback` for local dev.
- `FRONTEND_BASE_URL` — where the OAuth callback redirects the user after writing the connection. Defaults to `http://localhost:8081`.
- `OAUTH_ENCRYPTION_KEY` — base64-encoded 32 bytes used by `integrations/crypto.go` to AES-GCM wrap refresh + access tokens stored in `public.oauth_connections`. Generate with `openssl rand -base64 32`. Without it the integrations crypto fails closed.

## Domain knowledge worth carrying forward

- **GoWA is unofficial.** Aggressive sending, no human-like delays, or replying to non-allowlisted strangers risks WhatsApp banning the connected number. The channel-level `test_mode` + `allowed_numbers` mechanism exists to keep AI replies scoped during onboarding for exactly this reason.
- **Channels are keyed by `device_id` inside `config` JSONB**, with a unique index `channels_tenant_device_unique`. Multiple WhatsApp numbers per tenant are supported by inserting multiple channel rows with distinct device_ids.
- **`conversations.is_name_manual`** — when an operator manually renames a contact in the inbox, we stop letting webhook-supplied names overwrite it. Preserve this when touching the upsert SQL.
- **The "ChannelID" the frontend cares about and the GoWA-side `device_id` are different things.** Internal channel UUID (public.channels.id) vs the WA-side device identifier (config->>'device_id'). The broker's `SendOutboundWA` needs the latter.
- See `SKILL.md` for the broader product vision (omnichannel: WA + IG phase 1, Tokopedia/Shopee/TikTok/LINE/Telegram later). Phase-2 channel work would slot into `internal/gateway_<channel>/` packages following the GoWA pattern.
- **Google integrations need these APIs enabled in the GCP project** that owns `GOOGLE_CLIENT_ID`: Gmail API, Google Sheets API, Google Docs API, **Google Drive API** (Drive is for the resource picker that lists the operator's spreadsheets/docs — calls fail with `SERVICE_DISABLED 403` until enabled). Console → APIs & Services → Library → search → Enable.

---
name: omnichannel-platform
description: Build a SaaS omnichannel messaging platform that connects WhatsApp, Instagram, and other channels into a unified inbox with multi-tenant support, chatbot engine, agent assignment, and analytics. Use this skill whenever the user wants to build, extend, or architect an omnichannel platform, unified inbox, customer messaging system, or any integration with WA/IG/Tokopedia/Shopee/TikTok messaging APIs. Also trigger for: multi-tenant SaaS design, WhatsApp gateway setup with GoWA, Instagram Messaging API integration, CS agent assignment systems, or chatbot/auto-reply engines for customer service platforms.
---

# Omnichannel Platform Skill

A skill for architecting and building a SaaS omnichannel messaging platform targeting enterprise clients (20+ CS agents, multi-brand), starting with WhatsApp + Instagram (Phase 1), expandable to Tokopedia, Shopee, TikTok, LINE, Telegram, and more.

---

## Context & Design Decisions

### Target
- **Segment:** Enterprise SaaS, multi-tenant, multi-brand
- **Phase 1 channels:** WhatsApp (via GoWA) + Instagram (via Meta Graph API)
- **Phase 2+ channels:** Tokopedia, Shopee, TikTok, Telegram, LINE, Facebook Messenger
- **Core features:** Unified inbox, auto-reply/chatbot, agent assignment, analytics

### Key Constraints
- WA integration uses **unofficial** GoWA (go-whatsapp-web-multidevice) — scan QR, not Business API
- IG integration uses **official** Meta Messenger Platform / Instagram Graph API
- Multi-tenant isolation is critical — one tenant's ban/issue must not affect others
- Platform must handle concurrent WA sessions per tenant (each WA number = 1 session)

---

## Tech Stack

### Backend
- **Go** — primary language (matches GoWA, high concurrency for WA sessions)
- **PostgreSQL** — primary DB, schema-per-tenant for isolation
- **Redis** — session state, pub/sub, queue, rate limiting
- **NATS or RabbitMQ** — async message broker between services

### Frontend
- **Next.js (React)** — unified inbox UI + analytics dashboard
- **Tailwind CSS** — styling
- **WebSocket** — real-time message delivery to agents

### Infrastructure (recommended)
- **Railway or Render** — for early stage (cheap, simple, auto-scale)
- **AWS (ECS + RDS + ElastiCache)** — when scaling post-PMF
- **Cloudflare** — CDN, DDoS protection, webhook routing

---

## Architecture

```
┌─────────────────────────────────────────────────────┐
│                   TENANT (Brand)                     │
│  ┌──────────┐  ┌──────────┐  ┌──────────────────┐  │
│  │ WA Acc 1 │  │ WA Acc 2 │  │   IG Account     │  │
│  └────┬─────┘  └────┬─────┘  └────────┬─────────┘  │
└───────┼─────────────┼─────────────────┼─────────────┘
        │             │                 │
┌───────▼─────────────▼─────────────────▼─────────────┐
│              MESSAGE GATEWAY / BROKER                │
│         (Normalize semua pesan ke 1 format)          │
└───────────────────────┬─────────────────────────────┘
                        │
        ┌───────────────┼───────────────┐
        ▼               ▼               ▼
┌──────────────┐ ┌─────────────┐ ┌───────────────┐
│  Chatbot /   │ │  Assignment │ │   Unified     │
│  Auto-reply  │ │   Engine    │ │    Inbox UI   │
└──────────────┘ └─────────────┘ └───────────────┘
                                          │
                                 ┌────────▼───────┐
                                 │   Analytics    │
                                 │   Dashboard    │
                                 └────────────────┘
```

---

## Service Breakdown

| Service | Responsibility |
|---|---|
| `gateway-wa` | Wrap GoWA, manage WA sessions per account, QR lifecycle |
| `gateway-ig` | Wrap Meta IG Messaging API, webhook verification |
| `message-broker` | Normalize all inbound/outbound to unified message schema |
| `chatbot-engine` | Rule-based + AI auto-reply, flow builder |
| `assignment-engine` | Round-robin / manual / skill-based agent assignment |
| `inbox-api` | REST + WebSocket API for frontend |
| `analytics-service` | Aggregate message data, generate reports |
| `auth-service` | Multi-tenant auth, JWT, role management (owner/admin/agent) |
| `tenant-service` | Tenant provisioning, billing hooks, channel configuration |

---

## Unified Message Schema

All channels normalize to this format before entering the broker:

```json
{
  "id": "msg_uuid",
  "tenant_id": "tenant_uuid",
  "channel": "whatsapp | instagram | tokopedia | ...",
  "account_id": "channel_account_uuid",
  "conversation_id": "conv_uuid",
  "direction": "inbound | outbound",
  "sender": {
    "id": "external_user_id",
    "name": "User Name",
    "avatar_url": "..."
  },
  "content": {
    "type": "text | image | video | audio | file | template",
    "text": "...",
    "media_url": "...",
    "caption": "..."
  },
  "timestamp": "ISO8601",
  "status": "sent | delivered | read | failed",
  "metadata": {}
}
```

---

## Multi-Tenant Strategy

Use **schema-per-tenant** in PostgreSQL:

```sql
-- Each tenant gets isolated schema
CREATE SCHEMA tenant_<uuid>;

-- Core tables replicated per schema:
-- conversations, messages, contacts, agents, assignments, labels, tags
```

- Pros: Strong isolation, easy per-tenant backup/restore, no cross-tenant data leaks
- Use a `public` schema only for tenant registry and billing

---

## WhatsApp (GoWA) Integration

**Repo:** https://github.com/aldinokemal/go-whatsapp-web-multidevice

### Key concerns:
1. **Session persistence** — store WhatsApp session files per account, survive restarts
2. **QR management** — expose QR code via API/UI for initial scan, notify tenant when expired
3. **Auto-reconnect** — detect disconnection, attempt reconnect, alert if failed
4. **Multi-account** — each tenant can have multiple WA numbers, each = isolated GoWA instance
5. **Rate limiting** — enforce per-account send limits to reduce ban risk
6. **Ban risk mitigation** — never blast, add human-like delays, respect typing indicators

### Session storage path:
```
/data/wa-sessions/{tenant_id}/{account_id}/
```

### GoWA REST endpoints used:
- `POST /send/message` — send text
- `POST /send/image` — send image
- `GET /app/login` — get QR
- `GET /app/devices` — list connected devices
- `POST /app/logout` — disconnect session

---

## Instagram (Meta Graph API) Integration

**Docs:** https://developers.facebook.com/docs/instagram-platform

### Setup requirements:
1. Instagram Business/Creator account linked to Facebook Page
2. Facebook App with `instagram_basic`, `instagram_manage_messages` permissions
3. Verified webhook endpoint (Meta calls it with `hub.challenge` verification)

### Webhook events to subscribe:
- `messages` — incoming DMs
- `messaging_seen` — read receipts
- `message_reactions` — reactions to messages

### Webhook verification endpoint:
```
GET /webhooks/instagram?hub.mode=subscribe&hub.challenge=XXX&hub.verify_token=YOUR_TOKEN
→ respond with hub.challenge value
```

### Sending messages:
```
POST https://graph.facebook.com/v18.0/{ig-user-id}/messages
{
  "recipient": { "id": "{ig-scoped-user-id}" },
  "message": { "text": "Hello!" }
}
```

### IG Messaging window:
- Can only send messages within **24 hours** of last user message
- After 24h: can only send approved Message Tags

---

## Agent Assignment Engine

### Assignment modes:
1. **Auto round-robin** — distribute evenly across online agents
2. **Manual** — supervisor assigns to specific agent
3. **Skill-based** — assign based on agent tags (e.g. "billing", "technical")
4. **Overflow** — auto-reassign if agent is inactive for N minutes

### Conversation states:
```
open → assigned → pending → resolved → reopened
```

---

## Chatbot / Auto-reply Engine

### Phase 1: Rule-based
- Keyword matching with priority order
- Time-based rules (outside office hours)
- Flow builder (if/then branching)
- Variables: `{customer_name}`, `{agent_name}`, `{queue_position}`

### Phase 2: AI-powered
- Connect to OpenAI / Anthropic API
- RAG with knowledge base (FAQ, product catalog)
- Handoff to human agent when confidence is low

---

## Critical Implementation Notes

1. **Message deduplication** — use `message_id` from each channel as idempotency key, ignore duplicates
2. **Webhook reliability** — acknowledge webhook immediately (200 OK), process async via queue
3. **WA QR expiry** — QR codes expire in ~60s, implement polling endpoint for frontend
4. **IG rate limits** — 200 API calls per hour per IG account, implement backoff
5. **Tenant isolation** — always scope DB queries to `tenant_id`, never allow cross-tenant access
6. **Agent presence** — track online/offline/busy status per agent for assignment engine

---

## Build Phases

### Phase 1 (WA + IG) — ~16 weeks
```
Week 1-2:  Auth + tenant management
Week 3-4:  Gateway WA (GoWA)
Week 5-6:  Gateway IG (Meta API)
Week 7-8:  Message broker + unified inbox UI
Week 9-10: Assignment engine
Week 11-12: Chatbot engine (rule-based)
Week 13-14: Analytics dashboard
Week 15-16: Testing, hardening, beta launch
```

### Phase 2 — Add Tokopedia + Shopee
- See Tokopedia Interaction API: https://developer.tokopedia.com/openapi/guide
- See Shopee Open Platform: https://open.shopee.com/developer-guide

### Phase 3 — Add Telegram, LINE, TikTok

---

## Channel API Availability Summary

| Channel | Chat API | Official | Approval |
|---|---|---|---|
| WhatsApp (GoWA) | ✅ | ❌ Unofficial | None |
| Instagram | ✅ | ✅ Meta | FB App review |
| Tokopedia | ✅ | ✅ | Developer console |
| Shopee | ⚠️ Limited | ✅ Partial | Apply + approval |
| TikTok | ✅ | ✅ | Developer account |
| Telegram | ✅ | ✅ | None (Bot API) |
| LINE | ✅ | ✅ | LINE Developer account |
| Facebook Messenger | ✅ | ✅ Meta | FB App review |
| Twitter/X DM | ⚠️ Paid | ✅ | Paid API plan |

---

## Reference Links

- GoWA: https://github.com/aldinokemal/go-whatsapp-web-multidevice
- Meta IG API: https://developers.facebook.com/docs/instagram-platform
- Tokopedia API: https://developer.tokopedia.com/openapi/guide
- Shopee Open Platform: https://open.shopee.com/developer-guide
- TikTok Business API: https://business-api.tiktok.com/portal/docs
- LINE Messaging API: https://developers.line.biz/en/docs/messaging-api/
- Telegram Bot API: https://core.telegram.org/bots/api

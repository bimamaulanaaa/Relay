# Relay

Relay is a multi-tenant CRM and AI-agent platform for running customer conversations over WhatsApp. Businesses connect their WhatsApp numbers, build AI agents on their own knowledge base, and handle every conversation from one inbox.

Live site: https://relayai.solutions

---

## Features

* **Multi-tenant**: every workspace gets its own isolated PostgreSQL schema.
* **Multiple WhatsApp numbers**: connect several numbers at once by scanning a QR code. Each connection is tracked by its own device ID.
* **Unified inbox**: real-time conversations over WebSocket, with a channel filter to isolate a single number.
* **AI auto-reply agents**: each agent has its own system prompt and knowledge base (uploaded documents). The agent reads the recent conversation for context.
* **LLM fallback chain**: chat models are configured as an ordered list across providers (OpenRouter, NVIDIA). If one fails or times out, the next one is tried.
* **Human handoff**: when a customer asks for a person, or the question is outside the knowledge base, the agent alerts a fallback WhatsApp number and stops auto-replying.
* **Voice cloning**: build a reply style from a WhatsApp chat export.
* **Google integrations**: sign in with Google, plus workspace-level Gmail, Sheets and Docs connections (tokens encrypted at rest with AES-256-GCM).
* **Billing**: three subscription tiers with iPaymu as the payment gateway.
* **Observability**: Prometheus metrics, a Grafana Alloy agent, and ready-made dashboards and alerts.

---

## Tech stack

| Layer | Technology |
| --- | --- |
| Frontend | Next.js 15, React 19, Tailwind CSS |
| Backend | Go 1.25, Gin, SQLx |
| Data | PostgreSQL (schema per tenant), Redis (pub/sub, WebSocket fan-out) |
| Auth | Firebase Authentication |
| WhatsApp | GoWA gateway |
| AI | OpenRouter and NVIDIA-hosted models, LlamaCloud for document parsing |
| Payments | iPaymu |
| Ops | Docker Compose, Nginx, Prometheus, Grafana Alloy |

---

## Local development

Everything runs in Docker.

### Prerequisites

* Docker with Docker Compose
* Git
* A Firebase project (Authentication enabled) and its service account
* At least one LLM key (for example an OpenRouter API key)

### 1. Clone

```bash
git clone https://github.com/bimamaulanaaa/Relay.git
cd Relay
```

### 2. Configure environment

```bash
cp .env.example .env
```

Fill in `.env`. The file documents each variable. The essentials:

* **Database and cache**: `POSTGRES_PASSWORD`, `REDIS_PASSWORD`
* **Security**: `JWT_SECRET`, `WHATSAPP_WEBHOOK_SECRET`, `OAUTH_ENCRYPTION_KEY` (generation commands are in the file)
* **LLM**: `OPENROUTER_API_KEY`, and optionally `LLM_CHAIN`, `NVIDIA_API_KEY_A`, `NVIDIA_API_KEY_B`
* **Firebase**: `FIREBASE_PROJECT_ID`, `FIREBASE_SERVICE_ACCOUNT_B64`, and the `NEXT_PUBLIC_FIREBASE_*` values for the web app
* **Payments** (only to test billing): `IPAYMU_VA`, `IPAYMU_API_KEY`. `IPAYMU_BASE_URL` defaults to the iPaymu sandbox.

Never commit `.env`. It is gitignored.

### 3. Start the stack

```bash
docker-compose up -d --build
```

The web container is a production build with no hot reload. After changing code in `frontend/src`, rebuild it with `docker-compose up -d --build web`. Do the same with `api` after backend changes.

### 4. Open the app

| Service | URL |
| --- | --- |
| Web dashboard | http://localhost:8081 |
| API | http://localhost:3000 |
| GoWA | http://localhost:3001 |

### 5. First-time setup

1. **Register** an account and sign in.
2. **Connect a device**: open `Channels`, generate a login QR under WhatsApp, and scan it from the phone.
3. **Build an agent**: open `AI Agents`, create an agent, add its knowledge base and set the human fallback number.
4. **Assign the agent**: back in `Channels`, link the agent to the connected WhatsApp number.

---

## Project layout

```
backend/
  cmd/api            API entrypoint
  cmd/llmcheck       CLI that runs sample customer messages through each LLM_CHAIN entry
  internal/
    auth, firebase   sign-in and token verification
    tenant, database workspace schemas and migrations
    gateway_wa       GoWA bridge: QR sessions, outbound messages
    broker           inbound webhooks, conversation history, LLM calls
    llm              provider clients and the fallback chain
    agents, knowledge  AI agents and their documents
    inbox            conversations and real-time delivery
    integrations     Google workspace connections
    billing          plans and iPaymu
    settings, dashboard, images, metrics
frontend/            Next.js app
deploy/              production compose file, Nginx, Alloy, Grafana, scripts
docker-compose.yml   local stack
```

Production deployment notes are in [deploy/README.md](deploy/README.md).

---

## WhatsApp usage

Relay reaches WhatsApp through the GoWA gateway. Use it within WhatsApp's terms and policies, and keep outbound volume reasonable. Numbers that send unsolicited or high-volume messages can be restricted by WhatsApp.

---

## License

Proprietary software belonging to Bima Maulana. All rights reserved.

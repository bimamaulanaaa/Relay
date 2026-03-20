# SatuChat (WhatsApp AI Platform)

SatuChat is a comprehensive Customer Relationship Management (CRM) and AI Agent platform specifically designed for businesses to integrate and automate operations over WhatsApp. 

It features a cutting-edge GoWA integration for WhatsApp Web (Unofficial) connections via QR codes, a sleek Next.js frontend, a high-performance Go-based backend broker, and built-in AI Auto-Reply capabilities powered by OpenRouter LLMs.

---

## 🌟 Key Features

* **Multi-Tenant Architecture**: Built to scale. Every workspace gets its own isolated PostgreSQL schema to ensure maximum data privacy and system resilience.
* **Multi-Channel WhatsApp Support**: Connect and manage multiple physical WhatsApp numbers simultaneously. Each connection is uniquely tracked by its device ID.
* **Unified Smart Inbox with Filtering**: View and interact with all incoming messages in real-time. Use the **Channel Filter dropdown** to isolate conversations from specific WhatsApp numbers.
* **AI Auto-Reply Agents**: Build persistent AI personas with their own dedicated Knowledge Bases and System Prompts.
  * *Context Awareness*: The AI automatically ingests the last 10 messages of a conversation to answer requests perfectly in context.
  * *LLM Integrations*: The AI seamlessly connects through OpenRouter targeting models like `arcee-ai/trinity-large-preview:free` and `gpt-4o`.
* **Low Confidence Fallback**: If a customer requests a human agent, or the AI faces questions outside its strict knowledge base, the AI will text an emergency fallback WhatsApp number to alert a human operator and exit the auto-reply loop.

---

## 🛠 Tech Stack

### Frontend
- Next.js 14
- React
- Tailwind CSS
- Lucide Icons (for UI components)

### Backend
- Golang (Go 1.21+)
- Gin-Gonic (Web Framework)
- SQLx (Database Driver)
- Docker & Docker Compose (Container Orchestration)

### Infrastructure & State
- PostgreSQL (Primary Data Store)
- Redis (Session Pub/Sub and WebSocket Message Distribution)
- GoWA (BaaS WhatsApp Gateway)

---

## 🚀 Installation & Local Development

This application is fully containerized using Docker, allowing you to spin up the entire microservices architecture instantly.

### Prerequisites
- Docker Desktop
- Git
- Docker Compose

### Step 1: Clone the Repository
```bash
git clone https://github.com/bimamaulanaaa/WhatsappAI.git
cd WhatsappAI
```

### Step 2: Environment Variables
Ensure that you have your API keys ready (if you want to switch or provide your own LLM credits). The project contains hardcoded defaults for OpenRouter, but standard `.env` variables control database access.

*(No explicit environment setup is strictly required by default if depending completely on the enclosed Docker setup, but verify ports are free).*

### Step 3: Launch Docker Containers
To build and start all microservices (PostgreSQL, Redis, GoBackend API, Next.js Web Frontend, and internal GoWA APIs):

```bash
docker-compose up -d --build
```

### Step 4: Access the Application
Once the containers finish building and booting, access the web dashboard:
* **Frontend UI**: http://localhost:8080
* **API Server**: http://localhost:3000

### Step 5: Setup and Configuration
1. **Register**: Start by creating an account and logging in to the dashboard.
2. **Connect Device**: Go to `Channels`, click on "Generate Login QR" under the WhatsApp panel, and scan it with a mobile device's WhatsApp application.
3. **Build AI**: Go to the `AI Agents` tab, create a new Agent, define its knowledge base, and specify the human fallback WhatsApp number.
4. **Assign Agent**: Return to the `Channels` tab and link the newly minted AI Agent to the active WhatsApp connection via the dropdown menu.

---

## 🏗 Architecture & Contribution
SatuChat's backend is modularly structured:
* `cmd/api`: The entrypoint routing REST requests.
* `internal/broker`: Handles inbound webhooks from GoWA, checks database schemas, formats conversation history, and invokes the LLM Inference module.
* `internal/llm`: Manages HTTP payloads sent to OpenRouter API.
* `internal/gateway_wa`: Facilitates QR session bridging and sends Outbound webhook replies back down through the device connection.

## 📄 License
This project is proprietary software belonging to Bima Maulana. All rights reserved.

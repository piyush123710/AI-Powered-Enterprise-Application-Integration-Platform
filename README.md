# Meridian Bridge — AI-Powered Enterprise Application Integration Platform

**Meridian Bridge** is a full-stack enterprise application integration control plane built with React, TypeScript, Tailwind CSS, Express/Node.js, and server-side Gemini AI (`@google/genai`). It provides a unified workspace to manage 14 connected enterprise applications, execute 28 live Node.js Express and Python FastAPI gateway routes, monitor 540+ synchronized dual-database transactions across PostgreSQL and MongoDB views, and enforce JWT, OAuth 2.0 PKCE, and Role-Based Access Control (RBAC).

---

## Key Capabilities

- **Centralized Integration Dashboard (14+ Connectors)**: Manage Salesforce CRM, NetSuite ERP, Stripe Billing, Snowflake Data Cloud, PostgreSQL Core Ledger, MongoDB Atlas Cluster, Slack Enterprise Grid, Workday HCM, Jira Cloud, AWS EventBridge & S3, Okta Identity Cloud, Shopify Plus, HubSpot Marketing Hub, and Zendesk Support. Includes live sync triggers, pause/resume controls, OAuth token rotation, and new connector registration.
- **28 Live-Testable API Gateway Endpoints**: Browse and execute 16 Node.js Express Gateway endpoints (`/api/v1/*`, `/api/auth/*`, `/api/ai/*`) and 12 Python FastAPI sync worker routes (`/api/fastapi/v1/*`) directly from the interactive API Explorer with real JWT Bearer authentication and latency timing.
- **540+ Dual-Database Transactions (PostgreSQL + MongoDB)**:
  - **PostgreSQL Relational Ledger**: Typed relational records (`tx_id`, `idempotency_key`, `entity_type`, `operation`, `amount_usd`, `latency_ms`, `http_status`) with parameterized server-side filtering.
  - **MongoDB Document Store**: Nested BSON/JSON event records across `webhook_payloads`, `transform_logs`, and `dead_letter_queue`.
  - **Batch Simulator**: Process new simulated transaction batches (`+25 Txns`) across both stores in real time.
- **Server-Side Gemini AI Workbench**:
  - **AI Schema Mapper** (`POST /api/ai/map-schema`): Analyzes inbound SaaS JSON payloads and generates canonical PostgreSQL or MongoDB field mappings, data types, transformation rules, and validation notes.
  - **AI Dead-Letter Diagnostics** (`POST /api/ai/diagnose-transaction`): Diagnoses failed transactions, proposes remediation steps and a repaired payload, and supports one-click replay back to the ledger.
  - **AI Dual-DB Query Copilot** (`POST /api/ai/query-copilot`): Translates plain-English queries into parameterized PostgreSQL SQL previews, MongoDB filter objects, and matching ledger rows.
- **JWT, OAuth 2.0 PKCE & RBAC Security**:
  - Server-signed HMAC-SHA256 JWT tokens held strictly in React memory.
  - Live role switcher (`admin`, `integration_engineer`, `auditor`) demonstrating server-side `403 Forbidden` vs `200 OK` enforcement.
  - OAuth 2.0 Authorization Code + PKCE (`S256`) exchange and grant revocation controls.

---

## Tech Stack

- **Frontend**: React 19, TypeScript, Vite, Tailwind CSS v4, Lucide Icons
- **Backend Gateway**: Node.js 22, Express 4, TypeScript (`tsx`)
- **AI Engine**: `@google/genai` (`gemini-4-hydrogen`) running server-side
- **Security**: Node `crypto` HMAC-SHA256 JWT signing/verification, OAuth 2.0 PKCE simulation, RBAC middleware

---

## Project Structure

```text
├── server.ts                  # Express server on port 3000 (API routes + Vite dev/prod static serving)
├── server/
│   ├── ai.ts                  # Server-side Gemini AI schema mapper, diagnostics, and NL query copilot
│   ├── auth.ts                # HMAC-SHA256 JWT issuance/verification and RBAC middleware
│   ├── datastore.ts           # 14 enterprise connectors + 540+ PostgreSQL/MongoDB transaction simulator
│   └── endpoints.ts           # Catalog of 28 Node.js Express & Python FastAPI endpoint specs
├── src/
│   ├── App.tsx                # Main workspace shell, sidebar navigation, in-memory JWT session state
│   ├── index.css              # Tailwind CSS v4 configuration & typography tokens
│   ├── lib/api.ts             # Typed fetch wrapper with Bearer token & latency measurement
│   ├── types/platform.ts      # Shared TypeScript interfaces
│   └── components/
│       ├── OverviewView.tsx
│       ├── ConnectorsView.tsx
│       ├── AiWorkbenchView.tsx
│       ├── EndpointsGatewayView.tsx
│       ├── TransactionsView.tsx
│       └── SecurityView.tsx
├── .env.example               # Environment variable template
└── package.json
```

---

## Environment Variables

Configure environment variables (for example via AI Studio **Settings > Secrets** or a local `.env` file based on `.env.example`):

- `GEMINI_API_KEY`: Required for server-side Gemini AI endpoints (`/api/ai/*`). Never exposed to the browser.
- `JWT_SECRET` *(optional)*: HMAC-SHA256 signing secret for JWTs. When omitted, the server generates a secure ephemeral 32-byte key in memory on startup.

---

## Getting Started

1. **Install dependencies**:
   ```bash
   npm install
   ```

2. **Start the development server** (Express backend + Vite middleware on port `3000`):
   ```bash
   npm run dev
   ```

3. **Type-check and build for production**:
   ```bash
   npm run lint
   npm run build
   ```

4. **Run the production server** (after `npm run build`):
   ```bash
   NODE_ENV=production npm start
   ```

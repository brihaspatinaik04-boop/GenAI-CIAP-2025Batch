# MinuteCraft AI - Meeting Minutes & Action Item Generator

**Student USN:** `2102508455`  
**Live Production URL:** [https://genai-ciap-2025batch-2102508455.vercel.app/](https://genai-ciap-2025batch-2102508455.vercel.app/)  
**Submission Pull Request:** [https://github.com/kamathn-blr/GenAI-CIAP-2025Batch/pull/6](https://github.com/kamathn-blr/GenAI-CIAP-2025Batch/pull/6)  
**Branch & Project Folder:** `2102508455`

MinuteCraft AI is an enterprise-grade meeting intelligence platform built with **React 18**, **TypeScript**, **Tailwind CSS**, and a **Node.js REST API middleware / Vercel Serverless backend**. It directly integrates with **Google Gemini** (via the official `@google/genai` SDK) to ingest meeting recordings, videos, and transcripts, generating structured executive summaries, key decisions, and actionable task lists with strict anti-hallucination guarantees.

---

## Architecture Overview

```
minute-craft-ai/
├── src/                               # Frontend Single Page Application (React 18 + TS)
│   ├── types/index.ts                 # Strong TypeScript domain models
│   ├── services/
│   │   ├── storageService.ts          # Local caching and client state
│   │   ├── aiService.ts               # Client-side fallback / BYOK integration
│   │   └── webhookService.ts          # Client webhook actions
│   ├── components/                    # Reusable UI component library (Buttons, Badges, Modals, etc.)
│   ├── views/                         # Full responsive views
│   │   ├── LandingPage.tsx            # Marketing hero & live interactive preview
│   │   ├── DashboardView.tsx          # Real-time KPIs, pending tasks, recent meetings
│   │   ├── TranscriptInputView.tsx    # Transcript ingestion + Web Speech API live dictation
│   │   ├── AudioUploadView.tsx        # In-browser audio recording & multimodal upload
│   │   ├── MeetingDetailView.tsx      # Executive summary, decision log, interactive action tracker
│   │   ├── MeetingHistoryView.tsx     # Full-text search, tag filter, and batch exports
│   │   ├── ApiKeyManagementView.tsx   # Cryptographic API key management & scope inspection
│   │   └── WebhookManagementView.tsx  # Webhook registration, HMAC secret, test ping, delivery logs
│   ├── App.tsx                        # Main view router
│   └── main.tsx                       # React DOM entry
│
├── server/                            # Backend Engine & REST API
│   ├── geminiService.ts               # Direct Google Gemini integration (Zod validation + anti-hallucination)
│   ├── restRouter.ts                  # HTTP REST API & export dispatcher
│   ├── auth.ts                        # Production authentication middleware (Bearer / X-API-Key)
│   ├── apiKeyStore.ts                 # Cryptographic SHA-256 key hashing & scope store
│   ├── meetingStore.ts                # Meeting & action item JSON storage engine
│   ├── webhookStore.ts                # Webhook registration & delivery log store
│   ├── webhookDelivery.ts             # HMAC-SHA256 signature signing, retry engine & dispatch
│   └── webhookValidator.ts            # SSRF protection & safe URL validation
│
├── api/
│   └── index.ts                       # Vercel Serverless Function entry point
│
├── docs/                              # Production Technical Documentation
│   ├── REST_API.md                    # Exhaustive REST API specification with curl examples
│   └── WEBHOOKS.md                    # Webhook architecture, security specs & signature verification guide
│
├── scripts/                           # Automated Verification & Test Suites
│   ├── run-all-tests.ts               # Unified test runner
│   ├── test-gemini-server.ts          # Google Gemini direct integration tests (zero-mock)
│   ├── test-production-auth.ts        # Cryptographic API key auth & scope tests
│   ├── test-rest-api.ts               # REST API CRUD & export endpoint tests
│   └── test-webhooks.ts               # Webhook delivery, SSRF, HMAC & retry tests
│
├── vercel.json                        # Vercel deployment configuration
├── .gitignore                         # Strict exclusion of .env, data, node_modules
├── .env.example                       # Environment template
└── package.json                       # Dependencies & test runners
```

---

## Key Features & Capabilities

### 1. Direct Server-Side Google Gemini Integration
- Powered by Google's official `@google/genai` (v1beta) SDK utilizing `gemini-2.5-flash`.
- **Zero Hallucination Constraint**: Strict prompt engineering and post-processing audit functions guarantee that missing attendees, assignees, or deadlines are strictly returned as `null` or unassigned—never fabricated.
- **Strict Zod Schema Enforcement**: All Gemini responses are validated against `MeetingMinutesOutputSchema`.
- **Server Health Check**: `GET /api/health` reports live connectivity to Google AI services.

### 2. Cryptographic API Key Authentication & Scopes
- **Generation**: High-entropy 256-bit cryptographically secure keys with `mc_live_` prefix.
- **Hashing**: Raw keys are shown exactly **once** upon creation and stored exclusively as SHA-256 cryptographic hashes (`apiKeyStore.ts`).
- **Flexible Auth Headers**: Supports both `X-API-Key: mc_live_...` and `Authorization: Bearer <key>`.
- **Scope Enforcement**: Granular permissions (`read`, `write`, `admin`).
- **Revocation**: Immediate key revocation with audit timestamps.

### 3. Production Webhook Engine
- **Event Catalog**: Dispatches `meeting.generated` and `action_items.extracted` events with ISO-8601 timestamps and unique UUIDs.
- **HMAC-SHA256 Signatures**: Every payload includes an `X-MinuteCraft-Signature: t=<timestamp>,v1=<hex_hmac>` header to prevent replay and spoofing attacks.
- **SSRF Attack Mitigation**: Blocks link-local addresses, loopback ranges (`127.0.0.1`), and cloud metadata IP (`169.254.169.254`).
- **Resilience**: 5000ms `AbortController` timeout and exponential backoff retry mechanism (3 attempts total) on network failures or 5xx responses.
- **Delivery Audit Logs**: Every webhook attempt (request, response status, duration, error) is persistently logged in `data/webhook_deliveries.json`.

### 4. REST API & Data Export Endpoints
- **CRUD Operations**: Complete endpoints for meetings and individual action items.
- **Dedicated Export Endpoints**:
  - `GET /api/meetings/export?format=csv|json`: Bulk export of meeting records.
  - `GET /api/meetings/:id/export?format=markdown|csv|json`: Single meeting export in Markdown, CSV, or structured JSON with automatic file attachment download headers (`Content-Disposition`).

---

## Deployment Guide (Vercel & Node.js)

### Deploying to Vercel
MinuteCraft is pre-configured for seamless Vercel deployment via `vercel.json` and `api/index.ts`.

1. **Install Vercel CLI & Login**:
   ```bash
   npm install -g vercel
   vercel login
   ```
2. **Set Environment Variables on Vercel**:
   - `GEMINI_API_KEY`: Your real Google Gemini API Key.
   - `GEMINI_MODEL`: `gemini-2.5-flash` (or `gemini-1.5-flash`).
   - `API_SECRET_KEY`: Master secret key for API administration.
3. **Deploy**:
   ```bash
   vercel --prod
   ```

### Running Locally

1. **Clone & Install Dependencies**:
   ```bash
   git clone <repo-url>
   cd minute-craft-ai
   npm install
   ```

2. **Configure Environment Variables**:
   Copy `.env.example` to `.env` and insert your credentials:
   ```bash
   cp .env.example .env
   ```
   ```env
   GEMINI_API_KEY=AIzaSy...
   GEMINI_MODEL=gemini-2.5-flash
   API_SECRET_KEY=minutecraft_sec_key_2026
   PORT=3000
   ```

3. **Start Development Server**:
   ```bash
   npm run dev
   ```
   Open `http://localhost:3000` in your browser.

4. **Production Build**:
   ```bash
   npm run build
   ```

---

## Automated Test Suites

MinuteCraft includes a unified test runner and standalone suites:

| Command | Target | Test Cases |
| :--- | :--- | :--- |
| `npm run test` | **Comprehensive Runner** | Runs all 4 test suites sequentially with summary |
| `npm run test:auth` | **API Key & Security** | 27 tests: hashing, raw secret concealment, scopes, revocation, 401/403 |
| `npm run test:api` | **REST API & Exports** | 16 tests: CRUD, generation, export (Markdown/CSV/JSON), deletion, 404s |
| `npm run test:webhooks` | **Webhook Engine** | 37 tests: SSRF protection, HMAC signing, retries, deliveries |
| `npm run test:gemini` | **Google Gemini Direct**| 14 tests: live Gemini generation, Zod schemas, zero-hallucination checks |

---

## Security & Compliance Audit Checklist

- [x] **No Hardcoded Secrets**: Secrets loaded exclusively from environment variables (`process.env`).
- [x] **Strict `.gitignore`**: `.env`, `.env.*`, `node_modules/`, `dist/`, and `data/*.json` strictly excluded.
- [x] **Cryptographic Hashing**: Raw API keys never stored in plain text; SHA-256 with hex encoding.
- [x] **SSRF Protection**: Internal network, private CIDRs, and AWS/GCP/Azure metadata IP addresses rejected.
- [x] **Input Validation**: Zod validation on every REST API payload with explicit error schemas.
- [x] **Zero Mock AI**: 100% verified against real Google Gemini API endpoints.

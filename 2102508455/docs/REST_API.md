# MinuteCraft AI - REST API Documentation & Reference

MinuteCraft AI provides a RESTful API designed for external applications, automation systems, Slack/Discord bots, Zapier/Make integrations, and webhooks.

---

## Base URL & Authentication

- **Base URL:** `http://localhost:3000` (or your deployed server host)
- **Content-Type:** `application/json`
- **Authentication:**
  - Configured via `API_SECRET_KEY` in `.env`.
  - Pass credentials in either header:
    - `Authorization: Bearer <API_SECRET_KEY>`
    - `x-api-key: <API_SECRET_KEY>`
  - The health check endpoint (`/api/health`) is public and does not require authentication.

---

## Summary of REST Endpoints

| Method | Endpoint | Description | Auth Required | Status Code |
| :--- | :--- | :--- | :--- | :--- |
| `GET` | `/api/health` | Service health & Gemini connectivity status | No | `200 OK` |
| `GET` | `/api/meetings` | List meetings with search, tag filters & pagination | Yes | `200 OK` |
| `POST` | `/api/meetings` | Manually create and store a meeting record | Yes | `201 Created` |
| `POST` | `/api/meetings/generate` | Generate minutes via Gemini AI & automatically store | Yes | `201 Created` / `200 OK` |
| `GET` | `/api/meetings/:id` | Retrieve a specific meeting by ID | Yes | `200 OK` / `404 Not Found` |
| `DELETE`| `/api/meetings/:id` | Delete a meeting and all its action items | Yes | `200 OK` / `404 Not Found` |
| `GET` | `/api/meetings/:id/action-items` | Get action items for a specific meeting | Yes | `200 OK` / `404 Not Found` |
| `PATCH` | `/api/meetings/:id/action-items/:actionId` | Update an action item status/assignee | Yes | `200 OK` / `404 Not Found` |
| `GET` | `/api/action-items` | Query action items globally across all meetings | Yes | `200 OK` |
| `PATCH` | `/api/action-items/:actionId` | Globally update an action item by ID | Yes | `200 OK` / `404 Not Found` |

---

## Detailed Endpoint Specifications

### 1. Health Check
Checks server health, version, uptime, and Google Gemini API connectivity.

**Request:**
```bash
curl -X GET http://localhost:3000/api/health
```

**Response (200 OK):**
```json
{
  "success": true,
  "data": {
    "status": "healthy",
    "timestamp": "2026-11-28T16:34:00.000Z",
    "service": "MinuteCraft AI REST Engine",
    "version": "1.0.0",
    "authRequired": true,
    "gemini": {
      "configured": true,
      "model": "gemini-2.5-flash",
      "reachable": true,
      "message": "Server-side Gemini API is online and authenticated."
    }
  }
}
```

---

### 2. List Meetings
Retrieves all meetings. Supports query parameters:
- `search`: Filter by keyword in title, summary, or attendees.
- `tag`: Filter by tag name.
- `limit`: Number of items per page (default: 50).
- `offset`: Pagination offset (default: 0).

**Request:**
```bash
curl -X GET "http://localhost:3000/api/meetings?limit=10&tag=Architecture" \
  -H "Authorization: Bearer minutecraft_sec_key_2026"
```

**Response (200 OK):**
```json
{
  "success": true,
  "data": {
    "items": [
      {
        "id": "meet-seed-1",
        "title": "Q4 Product Roadmap & Infrastructure Architecture Review",
        "date": "2026-11-25",
        "duration": "42 mins",
        "attendees": ["Alex Chen (VP Eng)", "Sarah Miller (Lead PM)"],
        "tags": ["Architecture", "Roadmap", "Sprint Planning"],
        "summary": "The leadership team aligned on Q4 architecture priorities...",
        "keyPoints": [
          "Legacy billing service decomposition into event-driven microservices"
        ],
        "decisions": [
          {
            "id": "dec-1",
            "decision": "Approved RFC-104: Adopt Kafka for real-time billing transaction events",
            "rationale": "Eliminates 320ms database lock latency",
            "impact": "high"
          }
        ],
        "actionItems": [
          {
            "id": "act-1",
            "meetingId": "meet-seed-1",
            "task": "Finalize Kafka topic partitioning and avro schema specs in repository",
            "assignee": "David Kim",
            "deadline": "2026-12-05",
            "priority": "high",
            "status": "in_progress"
          }
        ],
        "createdAt": "2026-11-25T14:30:00.000Z",
        "updatedAt": "2026-11-25T14:30:00.000Z",
        "providerUsed": "gemini"
      }
    ],
    "pagination": {
      "total": 1,
      "limit": 10,
      "offset": 0,
      "hasMore": false
    }
  }
}
```

---

### 3. Generate & Save Meeting from Transcript
Sends raw dialogue or notes to Google Gemini API with strict zero-hallucination constraints, extracts summary, decisions, and action items, and stores the record.

**Request:**
```bash
curl -X POST http://localhost:3000/api/meetings/generate \
  -H "Authorization: Bearer minutecraft_sec_key_2026" \
  -H "Content-Type: application/json" \
  -d '{
    "title": "Billing Webhooks Sync",
    "transcript": "David: Let us confirm the new Stripe billing webhooks rollout.\nElena: I will write the signature verification middleware by Thursday.\nDavid: Approved. Someone should also audit the old webhook retry queue eventually.",
    "save": true
  }'
```

**Response (201 Created):**
```json
{
  "success": true,
  "data": {
    "id": "meet-1795883643391-zn0b",
    "title": "Billing Webhooks Sync",
    "date": "2026-11-28",
    "duration": "15 mins",
    "attendees": ["David", "Elena"],
    "tags": ["Generated", "Billing"],
    "summary": "The team aligned on the Stripe billing webhooks rollout...",
    "keyPoints": [
      "Stripe billing webhook signature verification middleware development",
      "Eventual audit of the legacy webhook retry queue"
    ],
    "decisions": [
      {
        "id": "dec-1795883643391-0",
        "decision": "Approved implementation of signature verification middleware",
        "rationale": "Required to secure incoming webhook transactions",
        "impact": "high"
      }
    ],
    "actionItems": [
      {
        "id": "act-1795883643391-0",
        "meetingId": "meet-1795883643391-zn0b",
        "task": "Write the signature verification middleware",
        "assignee": "Elena",
        "deadline": "Thursday",
        "priority": "high",
        "status": "pending"
      },
      {
        "id": "act-1795883643391-1",
        "meetingId": "meet-1795883643391-zn0b",
        "task": "Audit the old webhook retry queue",
        "assignee": null,
        "deadline": null,
        "priority": "medium",
        "status": "pending"
      }
    ],
    "createdAt": "2026-11-28T16:34:03.391Z",
    "updatedAt": "2026-11-28T16:34:03.391Z",
    "providerUsed": "gemini"
  }
}
```

---

### 4. Create Meeting Directly
Directly inserts a structured meeting record.

**Request:**
```bash
curl -X POST http://localhost:3000/api/meetings \
  -H "Authorization: Bearer minutecraft_sec_key_2026" \
  -H "Content-Type: application/json" \
  -d '{
    "title": "Q1 AI Security Strategy",
    "summary": "Executive alignment on implementing mutual TLS across all microservices.",
    "keyPoints": ["Mutual TLS rollout for inter-service communication"],
    "decisions": [
      {
        "decision": "Mandate mTLS across Kubernetes cluster by Jan 20",
        "rationale": "Compliance and threat mitigation",
        "impact": "high"
      }
    ],
    "actionItems": [
      {
        "task": "Generate service mesh SPIFFE certificates",
        "assignee": "Alice Vance",
        "deadline": "2026-01-15",
        "priority": "high",
        "status": "pending"
      }
    ],
    "attendees": ["Alice Vance", "Bob Security"],
    "tags": ["Security", "mTLS"]
  }'
```

**Response (201 Created):**
```json
{
  "success": true,
  "data": {
    "id": "meet-1795883643391-zn0b",
    "title": "Q1 AI Security Strategy",
    "summary": "Executive alignment on implementing mutual TLS across all microservices.",
    "actionItems": [
      {
        "id": "act-1795883643391-0",
        "meetingId": "meet-1795883643391-zn0b",
        "task": "Generate service mesh SPIFFE certificates",
        "assignee": "Alice Vance",
        "deadline": "2026-01-15",
        "priority": "high",
        "status": "pending"
      }
    ]
  }
}
```

---

### 5. Retrieve a Single Meeting
**Request:**
```bash
curl -X GET http://localhost:3000/api/meetings/meet-seed-1 \
  -H "Authorization: Bearer minutecraft_sec_key_2026"
```

**Response (200 OK):**
```json
{
  "success": true,
  "data": {
    "id": "meet-seed-1",
    "title": "Q4 Product Roadmap & Infrastructure Architecture Review",
    "summary": "The leadership team aligned on Q4 architecture priorities...",
    "actionItems": [ ... ],
    "decisions": [ ... ]
  }
}
```

---

### 5b. Export Meeting Data (Markdown / CSV / JSON)
Exports single or all meetings in clean formats for integration, external documentation, or audits.

#### Single Meeting Export (`GET /api/meetings/:id/export?format=markdown|csv|json`)
**Request (Markdown):**
```bash
curl -X GET "http://localhost:3000/api/meetings/meet-seed-1/export?format=markdown" \
  -H "Authorization: Bearer minutecraft_sec_key_2026"
```
**Response (200 OK, Content-Type: `text/markdown`):**
```markdown
# Q4 Product Roadmap & Infrastructure Architecture Review

**Date:** 2026-11-25
**Attendees:** David Kim, Sarah Chen, Elena Rostova

---

## Executive Summary
The leadership team aligned on Q4 architecture priorities...

## Key Decisions
1. **Migrate core stream processing from RabbitMQ to Apache Kafka**
   - *Rationale:* Kafka provides immutable log replayability...
   - *Impact Level:* HIGH

## Action Items
- [ ] **Finalize Kafka topic partitioning and avro schema specs** | Owner: David Kim | Due: 2026-12-05 | Priority: high | Status: in_progress
```

#### Bulk Meetings Export (`GET /api/meetings/export?format=csv|json`)
**Request (CSV):**
```bash
curl -X GET "http://localhost:3000/api/meetings/export?format=csv" \
  -H "Authorization: Bearer minutecraft_sec_key_2026"
```
**Response (200 OK, Content-Type: `text/csv`):**
```csv
MeetingID,Title,Date,Summary,KeyPointsCount,DecisionsCount,ActionItemsCount,CreatedAt
"meet-seed-1","Q4 Product Roadmap & Infrastructure Architecture Review","2026-11-25","The leadership team...",3,2,2,"2026-11-25T14:30:00.000Z"
```

---

### 6. Retrieve Action Items for a Specific Meeting
**Request:**
```bash
curl -X GET http://localhost:3000/api/meetings/meet-seed-1/action-items \
  -H "Authorization: Bearer minutecraft_sec_key_2026"
```

**Response (200 OK):**
```json
{
  "success": true,
  "data": {
    "meetingId": "meet-seed-1",
    "meetingTitle": "Q4 Product Roadmap & Infrastructure Architecture Review",
    "total": 2,
    "items": [
      {
        "id": "act-1",
        "meetingId": "meet-seed-1",
        "task": "Finalize Kafka topic partitioning and avro schema specs in repository",
        "assignee": "David Kim",
        "deadline": "2026-12-05",
        "priority": "high",
        "status": "in_progress"
      }
    ]
  }
}
```

---

### 7. Update Action Item Status & Assignee
Update status (`pending` | `in_progress` | `completed`), assignee, deadline, or priority.

**Request:**
```bash
curl -X PATCH http://localhost:3000/api/meetings/meet-seed-1/action-items/act-1 \
  -H "Authorization: Bearer minutecraft_sec_key_2026" \
  -H "Content-Type: application/json" \
  -d '{
    "status": "completed",
    "assignee": "David Kim (Lead)"
  }'
```

**Response (200 OK):**
```json
{
  "success": true,
  "data": {
    "id": "act-1",
    "meetingId": "meet-seed-1",
    "task": "Finalize Kafka topic partitioning and avro schema specs in repository",
    "assignee": "David Kim (Lead)",
    "deadline": "2026-12-05",
    "priority": "high",
    "status": "completed"
  }
}
```

---

### 8. Global Action Items Query
Query action items across all meetings in the system.
Supported query parameters:
- `status`: `pending` | `in_progress` | `completed`
- `priority`: `high` | `medium` | `low`
- `assignee`: filter by assignee name substring

**Request:**
```bash
curl -X GET "http://localhost:3000/api/action-items?status=pending&priority=high" \
  -H "Authorization: Bearer minutecraft_sec_key_2026"
```

**Response (200 OK):**
```json
{
  "success": true,
  "data": {
    "total": 1,
    "items": [
      {
        "id": "act-2",
        "meetingId": "meet-seed-1",
        "meetingTitle": "Q4 Product Roadmap & Infrastructure Architecture Review",
        "task": "Upgrade staging EKS cluster to Kubernetes 1.31 and test ingress failover",
        "assignee": "Elena Rostova",
        "deadline": "2026-12-02",
        "priority": "high",
        "status": "pending"
      }
    ]
  }
}
```

---

### 9. Delete a Meeting
Deletes the meeting record and all associated action items.

**Request:**
```bash
curl -X DELETE http://localhost:3000/api/meetings/meet-1795883643391-zn0b \
  -H "Authorization: Bearer minutecraft_sec_key_2026"
```

**Response (200 OK):**
```json
{
  "success": true,
  "data": {
    "id": "meet-1795883643391-zn0b",
    "deleted": true,
    "message": "Meeting \"meet-1795883643391-zn0b\" has been deleted."
  }
}
```

---

---

### 10. Generate Production API Key (One-Time Display)
Creates a new 256-bit API key. Raw secret is returned once and NEVER stored on disk or database.

**Request:**
```bash
curl -X POST http://localhost:3000/api/auth/keys \
  -H "X-API-Key: minutecraft_sec_key_2026" \
  -H "Content-Type: application/json" \
  -d '{
    "name": "Zapier Production Sync",
    "scopes": ["read", "write"]
  }'
```

**Response (201 Created):**
```json
{
  "success": true,
  "data": {
    "id": "key_1795884100_a1b2c3d4",
    "name": "Zapier Production Sync",
    "prefix": "mc_live_3f1a",
    "maskedKey": "mc_live_3f1a••••••••••••8b2c",
    "scopes": ["read", "write"],
    "status": "active",
    "createdAt": "2026-11-28T16:41:00.000Z",
    "apiKey": "mc_live_3f1a7d8e9c0b1a2f3e4d5c6b7a8f9e0d1c2b3a4f5e6d7c8b9a0f1e2d3c4b5a6",
    "warning": "This API key will NEVER be shown again. Store it securely in your client or password manager."
  }
}
```

---

### 11. List API Keys (Metadata Only)
Lists existing keys. Strictly omits hashes and raw keys to prevent credential leakage.

**Request:**
```bash
curl -X GET http://localhost:3000/api/auth/keys \
  -H "X-API-Key: mc_live_3f1a7d8e9c0b1a2f3e4d5c6b7a8f9e0d1c2b3a4f5e6d7c8b9a0f1e2d3c4b5a6"
```

**Response (200 OK):**
```json
{
  "success": true,
  "data": {
    "total": 1,
    "items": [
      {
        "id": "key_1795884100_a1b2c3d4",
        "name": "Zapier Production Sync",
        "prefix": "mc_live_3f1a",
        "maskedKey": "mc_live_3f1a••••••••••••8b2c",
        "scopes": ["read", "write"],
        "status": "active",
        "createdAt": "2026-11-28T16:41:00.000Z",
        "lastUsedAt": "2026-11-28T16:41:05.000Z"
      }
    ]
  }
}
```

---

### 12. Revoke API Key
Permanently revokes an API key. Subsequent requests using this key will be rejected immediately with HTTP 403 Forbidden (`FORBIDDEN_KEY_REVOKED`).

**Request:**
```bash
curl -X POST http://localhost:3000/api/auth/keys/key_1795884100_a1b2c3d4/revoke \
  -H "X-API-Key: minutecraft_sec_key_2026"
```

**Response (200 OK):**
```json
{
  "success": true,
  "data": {
    "message": "API Key \"Zapier Production Sync\" has been revoked permanently.",
    "key": {
      "id": "key_1795884100_a1b2c3d4",
      "name": "Zapier Production Sync",
      "status": "revoked",
      "revokedAt": "2026-11-28T16:41:10.000Z"
    }
  }
}
```

---

## Error Handling & Status Codes

All errors return a standardized JSON error envelope:

| Status Code | Error Code | Description |
| :--- | :--- | :--- |
| `400 Bad Request` | `VALIDATION_ERROR` | Request body or query parameters failed Zod schema validation. |
| `401 Unauthorized` | `UNAUTHORIZED_MISSING_KEY` | Missing API key in `X-API-Key` or `Authorization` header. |
| `401 Unauthorized` | `UNAUTHORIZED_INVALID_KEY` | Invalid API key provided. |
| `403 Forbidden` | `FORBIDDEN_KEY_REVOKED` | API key has been revoked and is permanently disabled. |
| `403 Forbidden` | `FORBIDDEN_INSUFFICIENT_SCOPE` | Key lacks necessary permission (e.g. read-only key attempting write). |
| `404 Not Found` | `NOT_FOUND` | Meeting or Action Item ID not found. |
| `429 Too Many Requests` | `RATE_LIMIT_EXCEEDED` | Google Gemini API quota or rate limit exceeded. |
| `500 Internal Error` | `MISSING_API_KEY` | `GEMINI_API_KEY` is not set in `.env`. |
| `502 Bad Gateway` | `API_FAILURE` | Upstream Gemini API connection failure. |

**Sample Error Response (403 Forbidden - Revoked Key):**
```json
{
  "success": false,
  "error": {
    "code": "FORBIDDEN_KEY_REVOKED",
    "message": "API key \"Zapier Production Sync\" (mc_live_3f1a••••••••••••8b2c) was revoked on 2026-11-28T16:41:10.000Z and is permanently disabled."
  }
}
```

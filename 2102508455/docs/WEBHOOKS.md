# MinuteCraft AI - Production Webhooks Guide & Reference

MinuteCraft AI provides an event-driven webhook delivery architecture that automatically pushes structured meeting minutes, decisions, and action items to external applications (Slack, Discord, Zapier, Make, Pipedream, Jira, custom endpoints).

---

## Supported Events

| Event Name | Description |
| :--- | :--- |
| **`meeting.generated`** | Fired immediately when meeting minutes, summary, and decisions are finalized by Gemini AI. |
| **`action_items.extracted`** | Fired when actionable tasks, assignees, and deadlines are extracted from the dialogue. |
| **`webhook.test`** | Fired on-demand when testing endpoint connectivity via the dashboard or API. |

---

## Event Payload Format

Every webhook notification is delivered as a JSON object with a unique event ID and ISO timestamp:

```json
{
  "id": "evt_1795885000_a1b2c3d4e5f6",
  "event": "meeting.generated",
  "timestamp": "2026-11-28T16:54:00.000Z",
  "data": {
    "meetingId": "meet-1795885000-xyz",
    "title": "Infrastructure Incident Postmortem",
    "date": "2026-11-28",
    "duration": "15 mins",
    "attendees": ["Alex", "Elena"],
    "tags": ["Generated", "Infrastructure"],
    "summary": "The team conducted a postmortem regarding recent worker pod latency...",
    "keyPoints": [
      "Scaling worker pods by 50%",
      "Updating Helm chart values"
    ],
    "decisionsCount": 1,
    "actionItemsCount": 1,
    "decisions": [
      {
        "id": "dec-1795885000-0",
        "decision": "Scale worker pods by 50%",
        "rationale": "Prevent CPU throttling during peak traffic",
        "impact": "high"
      }
    ],
    "actionItems": [
      {
        "id": "act-1795885000-0",
        "meetingId": "meet-1795885000-xyz",
        "task": "Update the Helm values file",
        "assignee": "Elena",
        "deadline": "Wednesday",
        "priority": "high",
        "status": "pending"
      }
    ],
    "createdAt": "2026-11-28T16:54:00.000Z"
  }
}
```

---

## Delivery Headers

Every HTTP POST request sent by MinuteCraft AI includes the following headers:

| Header Name | Example Value | Description |
| :--- | :--- | :--- |
| `User-Agent` | `MinuteCraft-Webhooks/1.0` | Client identifier. |
| `Content-Type` | `application/json` | JSON payload. |
| `X-MinuteCraft-Event` | `meeting.generated` | The event type. |
| `X-MinuteCraft-Delivery` | `del_1795885000_7c9a` | Unique ID for this delivery attempt. |
| `X-MinuteCraft-Timestamp`| `1795885000` | Unix epoch timestamp (seconds) when sent. |
| `X-MinuteCraft-Signature`| `t=1795885000,v1=9f8e...` | Cryptographic HMAC-SHA256 signature for verification. |

---

## Cryptographic Signature Verification (HMAC-SHA256)

To ensure that incoming webhooks are authentic and tamper-proof, verify the `X-MinuteCraft-Signature` header in your server code.

### Verification Algorithm:
1. Extract the timestamp `t` and signature `v1` from the `X-MinuteCraft-Signature` header:
   ```
   X-MinuteCraft-Signature: t=1795885000,v1=a1b2c3d4e5f6...
   ```
2. Verify timestamp tolerance (within 300 seconds) to prevent replay attacks:
   ```ts
   if (Math.abs(Date.now() / 1000 - timestamp) > 300) {
     throw new Error('Signature timestamp too old');
   }
   ```
3. Prepare the signed string:
   ```
   signedPayload = `${t}.${rawRequestBodyString}`
   ```
4. Compute HMAC-SHA256 using your webhook signing secret:
   ```ts
   const expectedSignature = crypto
     .createHmac('sha256', webhookSecret)
     .update(signedPayload)
     .digest('hex');
   ```
5. Compare signatures using constant-time comparison:
   ```ts
   crypto.timingSafeEqual(Buffer.from(v1), Buffer.from(expectedSignature));
   ```

### Node.js Verification Example:
```javascript
const crypto = require('crypto');

function verifyWebhook(secret, signatureHeader, rawBody) {
  const parts = signatureHeader.split(',');
  const t = parts.find(p => p.startsWith('t=')).slice(2);
  const v1 = parts.find(p => p.startsWith('v1=')).slice(3);

  const signedPayload = `${t}.${rawBody}`;
  const hmac = crypto.createHmac('sha256', secret).update(signedPayload).digest('hex');

  return crypto.timingSafeEqual(Buffer.from(v1), Buffer.from(hmac));
}
```

---

## Retries & Timeout Policy

1. **Timeout**: If the target destination does not respond within **5,000 milliseconds**, the request is aborted and marked as timed out.
2. **Exponential Backoff Retries**:
   - Deliveries that fail due to network drops, timeouts, or HTTP 5xx server errors are retried automatically up to **3 total attempts** with exponential backoff (`500ms`, `1000ms`).
   - Client errors (HTTP 4xx like `400 Bad Request` or `404 Not Found`) are **never retried** to avoid duplicate errors.
3. **Audit Trail**: Every attempt, duration in milliseconds, response code, and response preview is saved in the delivery log.

---

## Webhook REST Endpoints

### 1. Register Webhook
**POST `/api/webhooks`**
```bash
curl -X POST http://localhost:3000/api/webhooks \
  -H "X-API-Key: minutecraft_sec_key_2026" \
  -H "Content-Type: application/json" \
  -d '{
    "name": "Production Slack Alerts",
    "url": "https://hooks.slack.com/services/...",
    "events": ["meeting.generated", "action_items.extracted"],
    "isActive": true
  }'
```

### 2. Send Test Ping
**POST `/api/webhooks/:id/test`**
```bash
curl -X POST http://localhost:3000/api/webhooks/wh_12345/test \
  -H "X-API-Key: minutecraft_sec_key_2026"
```

### 3. Retrieve Delivery Logs
**GET `/api/webhook-deliveries?limit=20`**
```bash
curl -X GET "http://localhost:3000/api/webhook-deliveries?limit=20" \
  -H "X-API-Key: minutecraft_sec_key_2026"
```

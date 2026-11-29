import crypto from 'crypto';
import { RegisteredWebhook, WebhookDeliveryRecord, WebhookEvent, webhookStore } from './webhookStore.js';
import { StoredMeeting } from './meetingStore.js';
import { validateWebhookUrl } from './webhookValidator.js';

export interface WebhookEventEnvelope<T = any> {
  id: string; // Unique event ID e.g. evt_179588...
  event: WebhookEvent;
  timestamp: string; // ISO 8601 timestamp
  data: T;
}

const DEFAULT_TIMEOUT_MS = 5000;
const MAX_RETRIES = 2; // 1 initial attempt + up to 2 retries = 3 total attempts

/**
 * Computes cryptographic HMAC-SHA256 signature for webhook payload.
 * Header format: t=<timestamp>,v1=<hmac_hex>
 */
export function generateWebhookSignature(secret: string, timestampSeconds: number, rawPayload: string): string {
  const signedContent = `${timestampSeconds}.${rawPayload}`;
  const hmac = crypto.createHmac('sha256', secret).update(signedContent).digest('hex');
  return `t=${timestampSeconds},v1=${hmac}`;
}

/**
 * Verifies an incoming webhook signature.
 */
export function verifyWebhookSignature(secret: string, signatureHeader: string, rawPayload: string, toleranceSeconds = 300): boolean {
  if (!signatureHeader) return false;

  const parts = signatureHeader.split(',');
  const tPart = parts.find(p => p.startsWith('t='));
  const v1Part = parts.find(p => p.startsWith('v1='));

  if (!tPart || !v1Part) return false;

  const timestamp = parseInt(tPart.slice(2), 10);
  const signature = v1Part.slice(3);

  // Replay attack protection (within tolerance window)
  const currentSeconds = Math.floor(Date.now() / 1000);
  if (Math.abs(currentSeconds - timestamp) > toleranceSeconds) {
    return false;
  }

  const expectedSignature = generateWebhookSignature(secret, timestamp, rawPayload);
  const expectedV1 = expectedSignature.split('v1=')[1];

  try {
    return crypto.timingSafeEqual(Buffer.from(signature), Buffer.from(expectedV1));
  } catch {
    return false;
  }
}

/**
 * Delivers an event envelope to a single registered webhook with timeout, HMAC signing, and exponential retry.
 */
export async function deliverToWebhook(
  webhook: RegisteredWebhook,
  envelope: WebhookEventEnvelope
): Promise<WebhookDeliveryRecord> {
  const deliveryId = `del_${Date.now()}_${crypto.randomBytes(4).toString('hex')}`;
  const rawPayload = JSON.stringify(envelope);
  const timestampSeconds = Math.floor(Date.now() / 1000);
  const signature = generateWebhookSignature(webhook.secret, timestampSeconds, rawPayload);

  const requestHeaders = {
    'Content-Type': 'application/json',
    'User-Agent': 'MinuteCraft-Webhooks/1.0',
    'X-MinuteCraft-Event': envelope.event,
    'X-MinuteCraft-Delivery': deliveryId,
    'X-MinuteCraft-Timestamp': String(timestampSeconds),
    'X-MinuteCraft-Signature': signature
  };

  // Safe URL validation before delivery
  const urlCheck = validateWebhookUrl(webhook.url);
  if (!urlCheck.isValid) {
    const record: WebhookDeliveryRecord = {
      id: deliveryId,
      eventId: envelope.id,
      webhookId: webhook.id,
      webhookName: webhook.name,
      url: webhook.url,
      event: envelope.event,
      status: 'failed',
      attempts: 0,
      durationMs: 0,
      requestHeaders,
      payload: envelope,
      error: `SSRF Validation Error: ${urlCheck.error}`,
      timestamp: new Date().toISOString()
    };
    webhookStore.addDelivery(record);
    return record;
  }

  let attempt = 0;
  let lastError: string | undefined;
  let lastStatus: number | undefined;
  let lastBody: string | undefined;
  const startTime = Date.now();

  while (attempt <= MAX_RETRIES) {
    attempt++;
    const controller = new AbortController();
    const timeoutId = setTimeout(() => controller.abort(), DEFAULT_TIMEOUT_MS);

    try {
      const response = await fetch(urlCheck.sanitizedUrl!, {
        method: 'POST',
        headers: requestHeaders,
        body: rawPayload,
        signal: controller.signal
      });

      clearTimeout(timeoutId);
      lastStatus = response.status;
      lastBody = await response.text().catch(() => '');

      // HTTP 2xx: Delivery succeeded!
      if (response.ok) {
        const record: WebhookDeliveryRecord = {
          id: deliveryId,
          eventId: envelope.id,
          webhookId: webhook.id,
          webhookName: webhook.name,
          url: webhook.url,
          event: envelope.event,
          status: 'success',
          attempts: attempt,
          statusCode: lastStatus,
          durationMs: Date.now() - startTime,
          requestHeaders,
          payload: envelope,
          responseBody: lastBody.slice(0, 500),
          timestamp: new Date().toISOString()
        };
        webhookStore.addDelivery(record);
        return record;
      }

      // HTTP 4xx (Client errors) should NOT be retried (e.g. 400 Bad Request, 401 Unauthorized)
      if (response.status >= 400 && response.status < 500) {
        lastError = `Target endpoint rejected payload with HTTP ${response.status}: ${lastBody.slice(0, 200)}`;
        break;
      }

      // HTTP 5xx: Server error at destination -> eligible for retry
      lastError = `Target endpoint failed with HTTP ${response.status}`;
    } catch (err: any) {
      clearTimeout(timeoutId);
      if (err.name === 'AbortError') {
        lastError = `Webhook delivery timed out after ${DEFAULT_TIMEOUT_MS}ms`;
      } else {
        lastError = err.message || 'Network connection failed';
      }
    }

    // Exponential backoff wait before next attempt: 500ms * 2^(attempt-1)
    if (attempt <= MAX_RETRIES) {
      const waitMs = 500 * Math.pow(2, attempt - 1);
      await new Promise(r => setTimeout(r, waitMs));
    }
  }

  // Delivery exhausted or unrecoverable error
  const failedRecord: WebhookDeliveryRecord = {
    id: deliveryId,
    eventId: envelope.id,
    webhookId: webhook.id,
    webhookName: webhook.name,
    url: webhook.url,
    event: envelope.event,
    status: 'failed',
    attempts: attempt,
    statusCode: lastStatus,
    durationMs: Date.now() - startTime,
    requestHeaders,
    payload: envelope,
    responseBody: lastBody ? lastBody.slice(0, 500) : undefined,
    error: lastError,
    timestamp: new Date().toISOString()
  };

  webhookStore.addDelivery(failedRecord);
  return failedRecord;
}

/**
 * Dispatches a meeting.generated event to all active subscribed webhooks.
 */
export async function dispatchMeetingGenerated(meeting: StoredMeeting): Promise<WebhookDeliveryRecord[]> {
  const subscribers = webhookStore.getActiveSubscribers('meeting.generated');
  if (subscribers.length === 0) return [];

  const envelope: WebhookEventEnvelope = {
    id: `evt_${Date.now()}_${crypto.randomBytes(6).toString('hex')}`,
    event: 'meeting.generated',
    timestamp: new Date().toISOString(),
    data: {
      meetingId: meeting.id,
      title: meeting.title,
      date: meeting.date,
      duration: meeting.duration,
      attendees: meeting.attendees,
      tags: meeting.tags,
      summary: meeting.summary,
      keyPoints: meeting.keyPoints,
      decisionsCount: meeting.decisions.length,
      actionItemsCount: meeting.actionItems.length,
      decisions: meeting.decisions,
      actionItems: meeting.actionItems,
      createdAt: meeting.createdAt
    }
  };

  const deliveryPromises = subscribers.map(wh => deliverToWebhook(wh, envelope));
  return Promise.all(deliveryPromises);
}

/**
 * Dispatches an action_items.extracted event to all active subscribed webhooks.
 */
export async function dispatchActionItemsExtracted(meeting: StoredMeeting): Promise<WebhookDeliveryRecord[]> {
  const subscribers = webhookStore.getActiveSubscribers('action_items.extracted');
  if (subscribers.length === 0) return [];

  const envelope: WebhookEventEnvelope = {
    id: `evt_${Date.now()}_${crypto.randomBytes(6).toString('hex')}`,
    event: 'action_items.extracted',
    timestamp: new Date().toISOString(),
    data: {
      meetingId: meeting.id,
      meetingTitle: meeting.title,
      actionItems: meeting.actionItems,
      extractedCount: meeting.actionItems.length,
      highPriorityCount: meeting.actionItems.filter(a => a.priority === 'high').length
    }
  };

  const deliveryPromises = subscribers.map(wh => deliverToWebhook(wh, envelope));
  return Promise.all(deliveryPromises);
}

/**
 * Sends an immediate test ping event to verify webhook connectivity and signatures.
 */
export async function dispatchWebhookTest(webhook: RegisteredWebhook): Promise<WebhookDeliveryRecord> {
  const envelope: WebhookEventEnvelope = {
    id: `evt_test_${Date.now()}_${crypto.randomBytes(6).toString('hex')}`,
    event: 'webhook.test',
    timestamp: new Date().toISOString(),
    data: {
      message: 'This is a test notification from MinuteCraft AI to verify webhook endpoint reachability and HMAC signature verification.',
      webhookId: webhook.id,
      webhookName: webhook.name,
      test: true
    }
  };

  return deliverToWebhook(webhook, envelope);
}

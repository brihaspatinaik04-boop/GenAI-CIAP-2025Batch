import { WebhookConfig, WebhookEvent, WebhookLog, Meeting } from '../types';
import { storageService } from './storageService';

export const webhookService = {
  /**
   * Trigger webhooks configured for a specific event with meeting payload.
   */
  async dispatchEvent(event: WebhookEvent, meeting: Meeting): Promise<WebhookLog[]> {
    const webhooks = storageService.getWebhooks().filter(w => w.isActive && w.events.includes(event));
    const logs: WebhookLog[] = [];

    for (const wh of webhooks) {
      const payload = {
        event,
        timestamp: new Date().toISOString(),
        meeting: {
          id: meeting.id,
          title: meeting.title,
          date: meeting.date,
          duration: meeting.duration,
          attendees: meeting.attendees,
          summary: meeting.summary,
          decisionsCount: meeting.decisions.length,
          actionItemsCount: meeting.actionItems.length,
          decisions: meeting.decisions,
          actionItems: meeting.actionItems,
        }
      };

      const log = await this.sendPayload(wh, event, payload);
      logs.push(log);
    }

    return logs;
  },

  /**
   * Send a test webhook payload to verify connectivity.
   */
  async testWebhook(webhook: WebhookConfig): Promise<WebhookLog> {
    const payload = {
      event: 'test.ping' as WebhookEvent,
      timestamp: new Date().toISOString(),
      source: 'MinuteCraft AI Webhook Verification',
      test: true,
      message: 'This is a test notification from MinuteCraft AI to verify webhook endpoint reachability.'
    };

    return this.sendPayload(webhook, 'meeting.completed', payload);
  },

  /**
   * Internal sender that executes fetch and logs result.
   */
  async sendPayload(webhook: WebhookConfig, event: WebhookEvent, payload: any): Promise<WebhookLog> {
    const logId = `log-${Date.now()}-${Math.random().toString(36).substring(2, 7)}`;
    const startTime = Date.now();

    try {
      const response = await fetch(webhook.url, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'X-MinuteCraft-Event': event,
          'X-MinuteCraft-Delivery': logId,
          'X-MinuteCraft-Secret': webhook.secret || 'none',
        },
        body: JSON.stringify(payload)
      });

      const responseText = await response.text().catch(() => '');
      const isSuccess = response.ok;

      const log: WebhookLog = {
        id: logId,
        webhookId: webhook.id,
        webhookName: webhook.name,
        event,
        payload,
        timestamp: new Date().toISOString(),
        status: isSuccess ? 'success' : 'failed',
        responseCode: response.status,
        responseBody: responseText.slice(0, 300) || `HTTP ${response.status} ${response.statusText}`
      };

      // Update webhook last status in storage
      webhook.lastTriggeredAt = new Date().toISOString();
      webhook.lastStatus = isSuccess ? 'success' : 'failed';
      storageService.saveWebhook(webhook);
      storageService.addWebhookLog(log);

      return log;
    } catch (err: any) {
      const log: WebhookLog = {
        id: logId,
        webhookId: webhook.id,
        webhookName: webhook.name,
        event,
        payload,
        timestamp: new Date().toISOString(),
        status: 'failed',
        error: err.message || 'Network request failed (possibly CORS or invalid URL)'
      };

      webhook.lastTriggeredAt = new Date().toISOString();
      webhook.lastStatus = 'failed';
      storageService.saveWebhook(webhook);
      storageService.addWebhookLog(log);

      return log;
    }
  }
};

import fs from 'fs';
import path from 'path';

export type WebhookEvent = 'meeting.generated' | 'action_items.extracted' | 'decision.logged' | 'webhook.test';

export interface RegisteredWebhook {
  id: string;
  name: string;
  url: string;
  secret: string;
  events: WebhookEvent[];
  isActive: boolean;
  createdAt: string;
  updatedAt: string;
  lastTriggeredAt?: string;
  lastStatus?: 'success' | 'failed';
  lastStatusCode?: number;
}

export interface WebhookDeliveryRecord {
  id: string; // del_...
  eventId: string; // evt_...
  webhookId: string;
  webhookName: string;
  url: string;
  event: WebhookEvent;
  status: 'success' | 'failed';
  attempts: number;
  statusCode?: number;
  durationMs: number;
  requestHeaders: Record<string, string>;
  payload: Record<string, any>;
  responseBody?: string;
  error?: string;
  timestamp: string;
}

// On Vercel / AWS Lambda, the local filesystem is read-only except /tmp
const isServerless = Boolean(process.env.VERCEL || process.env.AWS_LAMBDA_FUNCTION_NAME);
const DATA_DIR = isServerless ? '/tmp' : path.resolve(process.cwd(), 'data');
const WEBHOOKS_FILE = path.join(DATA_DIR, 'webhooks.json');
const DELIVERIES_FILE = path.join(DATA_DIR, 'webhook_deliveries.json');

class WebhookStore {
  private webhooks: RegisteredWebhook[] = [];
  private deliveries: WebhookDeliveryRecord[] = [];

  constructor() {
    this.ensureDataFiles();
    this.load();
  }

  private ensureDataFiles() {
    if (!fs.existsSync(DATA_DIR)) {
      fs.mkdirSync(DATA_DIR, { recursive: true });
    }
    if (!fs.existsSync(WEBHOOKS_FILE)) {
      fs.writeFileSync(WEBHOOKS_FILE, JSON.stringify([], null, 2), 'utf-8');
    }
    if (!fs.existsSync(DELIVERIES_FILE)) {
      fs.writeFileSync(DELIVERIES_FILE, JSON.stringify([], null, 2), 'utf-8');
    }
  }

  private load() {
    try {
      this.webhooks = JSON.parse(fs.readFileSync(WEBHOOKS_FILE, 'utf-8'));
    } catch {
      this.webhooks = [];
    }
    try {
      this.deliveries = JSON.parse(fs.readFileSync(DELIVERIES_FILE, 'utf-8'));
    } catch {
      this.deliveries = [];
    }
  }

  private saveWebhooks() {
    try {
      fs.writeFileSync(WEBHOOKS_FILE, JSON.stringify(this.webhooks, null, 2), 'utf-8');
    } catch (err) {
      console.error('[WebhookStore] Failed to write webhooks file:', err);
    }
  }

  private saveDeliveries() {
    try {
      // Keep last 100 delivery records
      const trimmed = this.deliveries.slice(0, 100);
      fs.writeFileSync(DELIVERIES_FILE, JSON.stringify(trimmed, null, 2), 'utf-8');
    } catch (err) {
      console.error('[WebhookStore] Failed to write deliveries file:', err);
    }
  }

  public getAll(): RegisteredWebhook[] {
    this.load();
    return this.webhooks;
  }

  public getById(id: string): RegisteredWebhook | undefined {
    this.load();
    return this.webhooks.find(w => w.id === id);
  }

  public getActiveSubscribers(event: WebhookEvent): RegisteredWebhook[] {
    this.load();
    return this.webhooks.filter(w => w.isActive && w.events.includes(event));
  }

  public create(webhook: RegisteredWebhook): RegisteredWebhook {
    this.load();
    this.webhooks.unshift(webhook);
    this.saveWebhooks();
    return webhook;
  }

  public update(id: string, updates: Partial<RegisteredWebhook>): RegisteredWebhook | undefined {
    this.load();
    const index = this.webhooks.findIndex(w => w.id === id);
    if (index === -1) return undefined;

    const updated = {
      ...this.webhooks[index],
      ...updates,
      updatedAt: new Date().toISOString()
    };
    this.webhooks[index] = updated;
    this.saveWebhooks();
    return updated;
  }

  public delete(id: string): boolean {
    this.load();
    const beforeCount = this.webhooks.length;
    this.webhooks = this.webhooks.filter(w => w.id !== id);
    const deleted = this.webhooks.length < beforeCount;
    if (deleted) {
      this.saveWebhooks();
    }
    return deleted;
  }

  public addDelivery(record: WebhookDeliveryRecord): void {
    this.load();
    this.deliveries.unshift(record);
    this.saveDeliveries();

    // Update webhook last status
    const wh = this.webhooks.find(w => w.id === record.webhookId);
    if (wh) {
      wh.lastTriggeredAt = record.timestamp;
      wh.lastStatus = record.status;
      wh.lastStatusCode = record.statusCode;
      this.saveWebhooks();
    }
  }

  public getDeliveries(filter?: { webhookId?: string; event?: WebhookEvent; limit?: number }): WebhookDeliveryRecord[] {
    this.load();
    let result = [...this.deliveries];
    if (filter?.webhookId) {
      result = result.filter(d => d.webhookId === filter.webhookId);
    }
    if (filter?.event) {
      result = result.filter(d => d.event === filter.event);
    }
    return result.slice(0, filter?.limit || 50);
  }
}

export const webhookStore = new WebhookStore();

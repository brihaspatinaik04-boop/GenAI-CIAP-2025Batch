import { Meeting, ApiKeyConfig, WebhookConfig, WebhookLog, ActionItem, Decision } from '../types';

const STORAGE_KEYS = {
  MEETINGS: 'minutecraft_meetings',
  API_KEYS: 'minutecraft_api_keys',
  WEBHOOKS: 'minutecraft_webhooks',
  WEBHOOK_LOGS: 'minutecraft_webhook_logs',
};

// Seed sample meeting if empty
const INITIAL_MEETINGS: Meeting[] = [
  {
    id: 'meet-seed-1',
    title: 'Q4 Product Roadmap & Infrastructure Architecture Review',
    date: '2026-11-25',
    duration: '42 mins',
    attendees: ['Alex Chen (VP Eng)', 'Sarah Miller (Lead PM)', 'David Kim (Staff Architect)', 'Elena Rostova (DevOps)'],
    tags: ['Architecture', 'Roadmap', 'Sprint Planning', 'Kubernetes'],
    transcript: `Alex Chen: Let's kick off the Q4 architecture review. Sarah, what's our top priority for the next quarter?
Sarah Miller: Top priority is transitioning our legacy monolith billing service to the new event-driven microservice.
David Kim: I've prepared the RFC for Kafka event streaming. If we switch by December 15th, we can eliminate the latency bottleneck.
Elena Rostova: Infrastructure-wise, we need to upgrade the staging Kubernetes cluster to v1.31 first to support the new ingress controller.
Alex Chen: Agreed. Decision is made: let's approve David's Kafka RFC, but Elena must complete the cluster upgrade before migration starts. Sarah, assign action items with firm due dates.`,
    summary: 'The leadership team aligned on Q4 architecture priorities, focusing on transitioning the legacy billing monolith into an event-driven architecture powered by Kafka. The team officially approved RFC-104 for Kafka streaming with the prerequisite that DevOps upgrades the staging Kubernetes cluster to v1.31 first. Rollout target was confirmed for mid-December with zero downtime.',
    keyTopics: [
      'Legacy billing service decomposition into event-driven microservices',
      'Kafka event streaming RFC-104 approval and schema registry design',
      'Kubernetes staging cluster upgrade to v1.31 for modern ingress controller support',
      'Timeline confirmation and resource allocation across teams'
    ],
    decisions: [
      {
        id: 'dec-1',
        decision: 'Approved RFC-104: Adopt Kafka for real-time billing transaction events',
        rationale: 'Eliminates 320ms database lock latency and decouples downstream reporting services.',
        impact: 'high'
      },
      {
        id: 'dec-2',
        decision: 'Mandated Kubernetes v1.31 cluster upgrade prior to service deployment',
        rationale: 'Required for new ingress controller APIs and gateway routing rules.',
        impact: 'medium'
      }
    ],
    actionItems: [
      {
        id: 'act-1',
        task: 'Finalize Kafka topic partitioning and avro schema specs in repository',
        assignee: 'David Kim',
        dueDate: '2026-12-05',
        priority: 'high',
        status: 'in_progress'
      },
      {
        id: 'act-2',
        task: 'Upgrade staging EKS cluster to Kubernetes 1.31 and test ingress failover',
        assignee: 'Elena Rostova',
        dueDate: '2026-12-02',
        priority: 'high',
        status: 'pending'
      },
      {
        id: 'act-3',
        task: 'Prepare customer communication for scheduled maintenance window',
        assignee: 'Sarah Miller',
        dueDate: '2026-12-10',
        priority: 'medium',
        status: 'pending'
      }
    ],
    createdAt: new Date('2026-11-25T14:30:00Z').toISOString(),
    providerUsed: 'gemini'
  }
];

const INITIAL_API_KEYS: ApiKeyConfig[] = [
  {
    provider: 'gemini',
    apiKey: '',
    selectedModel: 'gemini-1.5-flash',
    isActive: true
  },
  {
    provider: 'openai',
    apiKey: '',
    selectedModel: 'gpt-4o-mini',
    isActive: false
  },
  {
    provider: 'groq',
    apiKey: '',
    selectedModel: 'llama-3.3-70b-versatile',
    isActive: false
  }
];

const INITIAL_WEBHOOKS: WebhookConfig[] = [
  {
    id: 'wh-1',
    name: 'Slack Engineering Announcements',
    url: 'https://hooks.slack.com/services/EXAMPLE/WEBHOOK/URL',
    secret: 'whsec_slack_engine_998',
    events: ['meeting.completed', 'action_items.generated'],
    isActive: false,
    createdAt: new Date().toISOString()
  }
];

export const storageService = {
  // Meetings
  getMeetings(): Meeting[] {
    const raw = localStorage.getItem(STORAGE_KEYS.MEETINGS);
    if (!raw) {
      localStorage.setItem(STORAGE_KEYS.MEETINGS, JSON.stringify(INITIAL_MEETINGS));
      return INITIAL_MEETINGS;
    }
    try {
      return JSON.parse(raw);
    } catch {
      return INITIAL_MEETINGS;
    }
  },

  getMeetingById(id: string): Meeting | undefined {
    return this.getMeetings().find(m => m.id === id);
  },

  saveMeeting(meeting: Meeting): void {
    const meetings = this.getMeetings();
    const index = meetings.findIndex(m => m.id === meeting.id);
    if (index >= 0) {
      meetings[index] = meeting;
    } else {
      meetings.unshift(meeting);
    }
    localStorage.setItem(STORAGE_KEYS.MEETINGS, JSON.stringify(meetings));
  },

  deleteMeeting(id: string): void {
    const meetings = this.getMeetings().filter(m => m.id !== id);
    localStorage.setItem(STORAGE_KEYS.MEETINGS, JSON.stringify(meetings));
  },

  updateActionItem(meetingId: string, actionId: string, updates: Partial<ActionItem>): void {
    const meetings = this.getMeetings();
    const meeting = meetings.find(m => m.id === meetingId);
    if (!meeting) return;
    const action = meeting.actionItems.find(a => a.id === actionId);
    if (!action) return;
    Object.assign(action, updates);
    localStorage.setItem(STORAGE_KEYS.MEETINGS, JSON.stringify(meetings));
  },

  // API Keys
  getApiKeys(): ApiKeyConfig[] {
    const raw = localStorage.getItem(STORAGE_KEYS.API_KEYS);
    if (!raw) {
      localStorage.setItem(STORAGE_KEYS.API_KEYS, JSON.stringify(INITIAL_API_KEYS));
      return INITIAL_API_KEYS;
    }
    try {
      return JSON.parse(raw);
    } catch {
      return INITIAL_API_KEYS;
    }
  },

  saveApiKey(config: ApiKeyConfig): void {
    const configs = this.getApiKeys();
    const index = configs.findIndex(c => c.provider === config.provider);
    if (index >= 0) {
      configs[index] = config;
    } else {
      configs.push(config);
    }
    localStorage.setItem(STORAGE_KEYS.API_KEYS, JSON.stringify(configs));
  },

  setActiveProvider(provider: string): void {
    const configs = this.getApiKeys().map(c => ({
      ...c,
      isActive: c.provider === provider
    }));
    localStorage.setItem(STORAGE_KEYS.API_KEYS, JSON.stringify(configs));
  },

  getActiveApiKey(): ApiKeyConfig | undefined {
    return this.getApiKeys().find(c => c.isActive && c.apiKey.trim().length > 0);
  },

  // Webhooks
  getWebhooks(): WebhookConfig[] {
    const raw = localStorage.getItem(STORAGE_KEYS.WEBHOOKS);
    if (!raw) {
      localStorage.setItem(STORAGE_KEYS.WEBHOOKS, JSON.stringify(INITIAL_WEBHOOKS));
      return INITIAL_WEBHOOKS;
    }
    try {
      return JSON.parse(raw);
    } catch {
      return INITIAL_WEBHOOKS;
    }
  },

  saveWebhook(webhook: WebhookConfig): void {
    const webhooks = this.getWebhooks();
    const index = webhooks.findIndex(w => w.id === webhook.id);
    if (index >= 0) {
      webhooks[index] = webhook;
    } else {
      webhooks.unshift(webhook);
    }
    localStorage.setItem(STORAGE_KEYS.WEBHOOKS, JSON.stringify(webhooks));
  },

  deleteWebhook(id: string): void {
    const webhooks = this.getWebhooks().filter(w => w.id !== id);
    localStorage.setItem(STORAGE_KEYS.WEBHOOKS, JSON.stringify(webhooks));
  },

  // Webhook Logs
  getWebhookLogs(): WebhookLog[] {
    const raw = localStorage.getItem(STORAGE_KEYS.WEBHOOK_LOGS);
    if (!raw) return [];
    try {
      return JSON.parse(raw);
    } catch {
      return [];
    }
  },

  addWebhookLog(log: WebhookLog): void {
    const logs = this.getWebhookLogs();
    logs.unshift(log);
    // Keep last 50 logs
    const trimmed = logs.slice(0, 50);
    localStorage.setItem(STORAGE_KEYS.WEBHOOK_LOGS, JSON.stringify(trimmed));
  },

  clearWebhookLogs(): void {
    localStorage.setItem(STORAGE_KEYS.WEBHOOK_LOGS, JSON.stringify([]));
  }
};

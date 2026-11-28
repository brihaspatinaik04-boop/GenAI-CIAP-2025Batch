export type AIProvider = 'gemini' | 'openai' | 'groq';

export type Priority = 'high' | 'medium' | 'low';
export type ActionStatus = 'pending' | 'in_progress' | 'completed';
export type Impact = 'high' | 'medium' | 'low';

export interface ActionItem {
  id: string;
  task: string;
  assignee: string;
  dueDate: string;
  priority: Priority;
  status: ActionStatus;
}

export interface Decision {
  id: string;
  decision: string;
  rationale: string;
  impact: Impact;
}

export interface Meeting {
  id: string;
  title: string;
  date: string;
  duration: string;
  attendees: string[];
  tags: string[];
  transcript?: string;
  audioFileName?: string;
  summary: string;
  keyTopics: string[];
  decisions: Decision[];
  actionItems: ActionItem[];
  rawAIResponse?: string;
  createdAt: string;
  providerUsed?: AIProvider;
}

export interface ApiKeyConfig {
  provider: AIProvider;
  apiKey: string;
  selectedModel: string;
  isActive: boolean;
  lastValidatedAt?: string;
  customEndpoint?: string;
}

export type WebhookEvent = 'meeting.completed' | 'action_items.generated' | 'decision.logged';

export interface WebhookConfig {
  id: string;
  name: string;
  url: string;
  secret: string;
  events: WebhookEvent[];
  isActive: boolean;
  createdAt: string;
  lastTriggeredAt?: string;
  lastStatus?: 'success' | 'failed';
}

export interface WebhookLog {
  id: string;
  webhookId: string;
  webhookName: string;
  event: WebhookEvent;
  payload: Record<string, any>;
  timestamp: string;
  status: 'success' | 'failed';
  responseCode?: number;
  responseBody?: string;
  error?: string;
}

export type ActiveScreen = 
  | 'landing'
  | 'dashboard'
  | 'new-transcript'
  | 'new-audio'
  | 'meeting-detail'
  | 'meeting-history'
  | 'api-keys'
  | 'webhooks';

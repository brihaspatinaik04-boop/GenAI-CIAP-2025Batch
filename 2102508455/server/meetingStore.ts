import fs from 'fs';
import path from 'path';

export interface ActionItem {
  id: string;
  meetingId: string;
  meetingTitle?: string;
  task: string;
  assignee: string | null;
  deadline: string | null;
  priority: 'high' | 'medium' | 'low';
  status: 'pending' | 'in_progress' | 'completed';
}

export interface Decision {
  id: string;
  decision: string;
  rationale: string;
  impact: 'high' | 'medium' | 'low';
}

export interface StoredMeeting {
  id: string;
  title: string;
  date: string;
  duration: string;
  attendees: string[];
  tags: string[];
  transcript?: string;
  summary: string;
  keyPoints: string[];
  decisions: Decision[];
  actionItems: ActionItem[];
  createdAt: string;
  updatedAt: string;
  providerUsed: string;
}

// On Vercel / AWS Lambda, the local filesystem is read-only except /tmp
const isServerless = Boolean(process.env.VERCEL || process.env.AWS_LAMBDA_FUNCTION_NAME);
const DATA_DIR = isServerless ? '/tmp' : path.resolve(process.cwd(), 'data');
const DATA_FILE = path.join(DATA_DIR, 'meetings.json');

const INITIAL_SEED: StoredMeeting[] = [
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
Alex Chen: Approved RFC-104 for Kafka streaming, but Elena must complete the cluster upgrade before migration starts.`,
    summary: 'The leadership team aligned on Q4 architecture priorities, focusing on transitioning the legacy billing monolith into an event-driven architecture powered by Kafka. The team officially approved RFC-104 with the prerequisite that DevOps upgrades the staging Kubernetes cluster to v1.31 first.',
    keyPoints: [
      'Legacy billing service decomposition into event-driven microservices',
      'Kafka event streaming RFC-104 approval and schema registry design',
      'Kubernetes staging cluster upgrade to v1.31'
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
        meetingId: 'meet-seed-1',
        meetingTitle: 'Q4 Product Roadmap & Infrastructure Architecture Review',
        task: 'Finalize Kafka topic partitioning and avro schema specs in repository',
        assignee: 'David Kim',
        deadline: '2026-12-05',
        priority: 'high',
        status: 'in_progress'
      },
      {
        id: 'act-2',
        meetingId: 'meet-seed-1',
        meetingTitle: 'Q4 Product Roadmap & Infrastructure Architecture Review',
        task: 'Upgrade staging EKS cluster to Kubernetes 1.31 and test ingress failover',
        assignee: 'Elena Rostova',
        deadline: '2026-12-02',
        priority: 'high',
        status: 'pending'
      }
    ],
    createdAt: new Date('2026-11-25T14:30:00Z').toISOString(),
    updatedAt: new Date('2026-11-25T14:30:00Z').toISOString(),
    providerUsed: 'gemini'
  }
];

class MeetingStore {
  private meetings: StoredMeeting[] = [];

  constructor() {
    this.ensureDataFile();
    this.load();
  }

  private ensureDataFile() {
    if (!fs.existsSync(DATA_DIR)) {
      fs.mkdirSync(DATA_DIR, { recursive: true });
    }
    if (!fs.existsSync(DATA_FILE)) {
      fs.writeFileSync(DATA_FILE, JSON.stringify(INITIAL_SEED, null, 2), 'utf-8');
    }
  }

  private load() {
    try {
      const content = fs.readFileSync(DATA_FILE, 'utf-8');
      this.meetings = JSON.parse(content);
    } catch {
      this.meetings = INITIAL_SEED;
    }
  }

  private save() {
    try {
      fs.writeFileSync(DATA_FILE, JSON.stringify(this.meetings, null, 2), 'utf-8');
    } catch (err) {
      console.error('[MeetingStore] Failed to write data file:', err);
    }
  }

  public getAll(filter?: { search?: string; tag?: string; limit?: number; offset?: number }): {
    items: StoredMeeting[];
    total: number;
  } {
    this.load();
    let result = [...this.meetings];

    if (filter?.search) {
      const q = filter.search.toLowerCase();
      result = result.filter(m =>
        m.title.toLowerCase().includes(q) ||
        m.summary.toLowerCase().includes(q) ||
        m.attendees.some(a => a.toLowerCase().includes(q))
      );
    }

    if (filter?.tag) {
      const tagLower = filter.tag.toLowerCase();
      result = result.filter(m => m.tags.some(t => t.toLowerCase() === tagLower));
    }

    const total = result.length;
    const offset = filter?.offset ?? 0;
    const limit = filter?.limit ?? 50;
    const paginated = result.slice(offset, offset + limit);

    return { items: paginated, total };
  }

  public getById(id: string): StoredMeeting | undefined {
    this.load();
    return this.meetings.find(m => m.id === id);
  }

  public create(meeting: StoredMeeting): StoredMeeting {
    this.load();
    this.meetings.unshift(meeting);
    this.save();
    return meeting;
  }

  public update(id: string, updates: Partial<StoredMeeting>): StoredMeeting | undefined {
    this.load();
    const index = this.meetings.findIndex(m => m.id === id);
    if (index === -1) return undefined;

    const updated = {
      ...this.meetings[index],
      ...updates,
      updatedAt: new Date().toISOString()
    };
    this.meetings[index] = updated;
    this.save();
    return updated;
  }

  public delete(id: string): boolean {
    this.load();
    const beforeCount = this.meetings.length;
    this.meetings = this.meetings.filter(m => m.id !== id);
    const deleted = this.meetings.length < beforeCount;
    if (deleted) {
      this.save();
    }
    return deleted;
  }

  public getActionItems(filter?: {
    meetingId?: string;
    status?: string;
    priority?: string;
    assignee?: string;
  }): ActionItem[] {
    this.load();
    let allActions: ActionItem[] = [];

    for (const m of this.meetings) {
      if (filter?.meetingId && m.id !== filter.meetingId) continue;
      for (const a of m.actionItems) {
        allActions.push({
          ...a,
          meetingId: m.id,
          meetingTitle: m.title
        });
      }
    }

    if (filter?.status) {
      allActions = allActions.filter(a => a.status === filter.status);
    }
    if (filter?.priority) {
      allActions = allActions.filter(a => a.priority === filter.priority);
    }
    if (filter?.assignee) {
      const q = filter.assignee.toLowerCase();
      allActions = allActions.filter(a => a.assignee && a.assignee.toLowerCase().includes(q));
    }

    return allActions;
  }

  public updateActionItem(
    actionId: string,
    meetingId: string | undefined,
    updates: Partial<ActionItem>
  ): ActionItem | undefined {
    this.load();
    for (const m of this.meetings) {
      if (meetingId && m.id !== meetingId) continue;
      const act = m.actionItems.find(a => a.id === actionId);
      if (act) {
        Object.assign(act, updates);
        m.updatedAt = new Date().toISOString();
        this.save();
        return act;
      }
    }
    return undefined;
  }
}

export const meetingStore = new MeetingStore();

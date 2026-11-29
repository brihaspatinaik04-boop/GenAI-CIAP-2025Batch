import { IncomingMessage, ServerResponse } from 'http';
import { z } from 'zod';
import crypto from 'crypto';
import fs from 'fs';
import path from 'path';
import { meetingStore, StoredMeeting } from './meetingStore.js';
import { 
  generateMeetingMinutesServer, 
  generateMeetingFromAudioFileServer,
  checkGeminiServerHealth 
} from './geminiService.js';
import { authenticateRequest } from './auth.js';
import { apiKeyStore, ApiKeyScope } from './apiKeyStore.js';
import { webhookStore, RegisteredWebhook, WebhookEvent } from './webhookStore.js';
import { validateWebhookUrl } from './webhookValidator.js';
import { 
  dispatchMeetingGenerated, 
  dispatchActionItemsExtracted, 
  dispatchWebhookTest 
} from './webhookDelivery.js';

// ----------------------------------------------------
// ZOD SCHEMAS FOR REST VALIDATION
// ----------------------------------------------------

const CreateMeetingSchema = z.object({
  title: z.string().min(1, 'Meeting title is required'),
  summary: z.string().min(5, 'Summary must be at least 5 characters'),
  keyPoints: z.array(z.string()).default([]),
  decisions: z.array(z.object({
    id: z.string().optional(),
    decision: z.string().min(1),
    rationale: z.string().min(1),
    impact: z.enum(['high', 'medium', 'low'])
  })).default([]),
  actionItems: z.array(z.object({
    id: z.string().optional(),
    task: z.string().min(1),
    assignee: z.string().nullable().optional(),
    deadline: z.string().nullable().optional(),
    priority: z.enum(['high', 'medium', 'low']).default('medium'),
    status: z.enum(['pending', 'in_progress', 'completed']).default('pending')
  })).default([]),
  attendees: z.array(z.string()).default([]),
  tags: z.array(z.string()).default([]),
  date: z.string().optional(),
  duration: z.string().optional(),
  transcript: z.string().optional()
});

const GenerateMeetingSchema = z.object({
  transcript: z.string().optional(),
  audioBase64: z.string().optional(),
  audioMimeType: z.string().optional(),
  title: z.string().optional(),
  duration: z.string().optional(),
  save: z.boolean().default(true),
  model: z.string().optional()
}).refine(data => (data.transcript && data.transcript.trim().length > 0) || (data.audioBase64 && data.audioBase64.trim().length > 0), {
  message: 'Either transcript text or an audio recording payload must be provided.'
});

const UpdateActionItemSchema = z.object({
  status: z.enum(['pending', 'in_progress', 'completed']).optional(),
  assignee: z.string().nullable().optional(),
  deadline: z.string().nullable().optional(),
  priority: z.enum(['high', 'medium', 'low']).optional(),
  task: z.string().min(1).optional()
});

const CreateApiKeySchema = z.object({
  name: z.string().min(1, 'Key name is required'),
  scopes: z.array(z.enum(['read', 'write', 'admin'])).default(['read', 'write'])
});

const RegisterWebhookSchema = z.object({
  name: z.string().min(1, 'Webhook name is required'),
  url: z.string().min(1, 'Webhook URL is required'),
  secret: z.string().optional(),
  events: z.array(z.enum(['meeting.generated', 'action_items.extracted', 'decision.logged', 'webhook.test'])).default(['meeting.generated', 'action_items.extracted']),
  isActive: z.boolean().default(true)
});

const UpdateWebhookSchema = z.object({
  name: z.string().min(1).optional(),
  url: z.string().min(1).optional(),
  secret: z.string().optional(),
  events: z.array(z.enum(['meeting.generated', 'action_items.extracted', 'decision.logged', 'webhook.test'])).optional(),
  isActive: z.boolean().optional()
});

// ----------------------------------------------------
// UTILITY FUNCTIONS & EXPORT GENERATORS
// ----------------------------------------------------

function exportMeetingToMarkdown(meeting: StoredMeeting): string {
  let md = `# ${meeting.title}\n\n`;
  md += `**Date:** ${meeting.date || new Date(meeting.createdAt).toISOString().split('T')[0]}\n`;
  if (meeting.duration) md += `**Duration:** ${meeting.duration}\n`;
  if (meeting.attendees && meeting.attendees.length > 0) {
    md += `**Attendees:** ${meeting.attendees.join(', ')}\n`;
  }
  md += `\n---\n\n## Executive Summary\n${meeting.summary}\n\n`;

  if (meeting.keyPoints && meeting.keyPoints.length > 0) {
    md += `## Key Discussion Points\n`;
    meeting.keyPoints.forEach(kp => {
      md += `- ${kp}\n`;
    });
    md += `\n`;
  }

  if (meeting.decisions && meeting.decisions.length > 0) {
    md += `## Key Decisions\n`;
    meeting.decisions.forEach((d, idx) => {
      md += `${idx + 1}. **${d.decision}**\n   - *Rationale:* ${d.rationale}\n   - *Impact Level:* ${d.impact.toUpperCase()}\n`;
    });
    md += `\n`;
  }

  if (meeting.actionItems && meeting.actionItems.length > 0) {
    md += `## Action Items\n`;
    meeting.actionItems.forEach(item => {
      const assignee = item.assignee || 'Unassigned';
      const deadline = item.deadline || 'No deadline specified';
      const check = item.status === 'completed' ? '[x]' : '[ ]';
      md += `- ${check} **${item.task}** | Owner: ${assignee} | Due: ${deadline} | Priority: ${item.priority} | Status: ${item.status}\n`;
    });
    md += `\n`;
  }

  return md;
}

function exportMeetingsToCsv(meetings: StoredMeeting[]): string {
  const headers = ['MeetingID', 'Title', 'Date', 'Summary', 'KeyPointsCount', 'DecisionsCount', 'ActionItemsCount', 'CreatedAt'];
  const rows = meetings.map(m => [
    `"${m.id}"`,
    `"${(m.title || '').replace(/"/g, '""')}"`,
    `"${m.date || ''}"`,
    `"${(m.summary || '').replace(/"/g, '""').replace(/\n/g, ' ')}"`,
    (m.keyPoints || []).length,
    (m.decisions || []).length,
    (m.actionItems || []).length,
    `"${m.createdAt}"`
  ].join(','));
  return [headers.join(','), ...rows].join('\n');
}

function exportMeetingActionItemsCsv(meeting: StoredMeeting): string {
  const headers = ['MeetingID', 'MeetingTitle', 'ActionItemID', 'Task', 'Assignee', 'Deadline', 'Priority', 'Status'];
  const rows = (meeting.actionItems || []).map(item => [
    `"${meeting.id}"`,
    `"${(meeting.title || '').replace(/"/g, '""')}"`,
    `"${item.id}"`,
    `"${(item.task || '').replace(/"/g, '""')}"`,
    `"${(item.assignee || 'Unassigned').replace(/"/g, '""')}"`,
    `"${(item.deadline || 'None').replace(/"/g, '""')}"`,
    `"${item.priority}"`,
    `"${item.status}"`
  ].join(','));
  return [headers.join(','), ...rows].join('\n');
}

function readJsonBody(req: IncomingMessage): Promise<any> {
  return new Promise((resolve, reject) => {
    let data = '';
    req.on('data', chunk => {
      data += chunk;
      if (data.length > 10 * 1024 * 1024) {
        reject(new Error('Payload too large (>10MB)'));
      }
    });
    req.on('end', () => {
      if (!data.trim()) {
        resolve({});
        return;
      }
      try {
        resolve(JSON.parse(data));
      } catch {
        reject(new Error('Malformed JSON payload'));
      }
    });
    req.on('error', err => reject(err));
  });
}

function sendResponse(res: ServerResponse, statusCode: number, payload: any) {
  res.statusCode = statusCode;
  res.setHeader('Content-Type', 'application/json');
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Methods', 'GET, POST, PATCH, PUT, DELETE, OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type, Authorization, x-api-key, X-API-Key');
  res.end(JSON.stringify(payload, null, 2));
}

// ----------------------------------------------------
// MAIN REST API ROUTER
// ----------------------------------------------------

export async function handleRestApi(
  req: IncomingMessage,
  res: ServerResponse,
  next?: () => void
): Promise<boolean> {
  const method = req.method || 'GET';
  const fullUrl = req.url || '';
  const [pathname, queryString] = fullUrl.split('?');
  const params = new URLSearchParams(queryString || '');

  // Only handle routes under /api
  if (!pathname.startsWith('/api')) {
    if (next) next();
    return false;
  }

  // Handle CORS Preflight
  if (method === 'OPTIONS') {
    sendResponse(res, 204, {});
    return true;
  }

  // 1. Health Check (Public, no auth needed)
  if (method === 'GET' && (pathname === '/api/health' || pathname === '/api/gemini/health')) {
    const geminiHealth = await checkGeminiServerHealth();
    sendResponse(res, 200, {
      success: true,
      data: {
        status: 'healthy',
        timestamp: new Date().toISOString(),
        service: 'MinuteCraft AI REST Engine',
        version: '1.0.0',
        auth: {
          type: 'X-API-Key or Bearer Token',
          hashing: 'SHA-256',
          totalKeys: apiKeyStore.listKeys().length,
          activeKeys: apiKeyStore.listKeys().filter(k => k.status === 'active').length
        },
        webhooks: {
          totalRegistered: webhookStore.getAll().length,
          activeSubscribers: webhookStore.getAll().filter(w => w.isActive).length
        },
        gemini: geminiHealth
      }
    });
    return true;
  }

  // ----------------------------------------------------
  // API KEY MANAGEMENT ENDPOINTS
  // ----------------------------------------------------

  // POST /api/auth/keys - Generate New Key (One-Time Raw Key Display)
  if (method === 'POST' && pathname === '/api/auth/keys') {
    const existingKeys = apiKeyStore.listKeys();
    if (existingKeys.length > 0) {
      const auth = authenticateRequest(req, 'admin');
      if (!auth.valid) {
        sendResponse(res, auth.statusCode || 401, {
          success: false,
          error: { code: auth.errorCode, message: auth.message }
        });
        return true;
      }
    }

    const rawBody = await readJsonBody(req);
    const parseResult = CreateApiKeySchema.safeParse(rawBody);

    if (!parseResult.success) {
      sendResponse(res, 400, {
        success: false,
        error: {
          code: 'VALIDATION_ERROR',
          message: 'Invalid key creation payload',
          details: parseResult.error.format()
        }
      });
      return true;
    }

    const { name, scopes } = parseResult.data;
    const generated = apiKeyStore.generateKey(name, scopes);

    sendResponse(res, 201, {
      success: true,
      data: {
        id: generated.keyMetadata.id,
        name: generated.keyMetadata.name,
        prefix: generated.keyMetadata.prefix,
        maskedKey: generated.keyMetadata.maskedKey,
        scopes: generated.keyMetadata.scopes,
        status: generated.keyMetadata.status,
        createdAt: generated.keyMetadata.createdAt,
        apiKey: generated.rawKey,
        warning: 'This API key will NEVER be shown again. Store it securely in your client or password manager.'
      }
    });
    return true;
  }

  // GET /api/auth/keys - List API Keys (Metadata only)
  if (method === 'GET' && pathname === '/api/auth/keys') {
    const auth = authenticateRequest(req, 'read');
    if (!auth.valid) {
      sendResponse(res, auth.statusCode || 401, {
        success: false,
        error: { code: auth.errorCode, message: auth.message }
      });
      return true;
    }

    const keys = apiKeyStore.listKeys();
    sendResponse(res, 200, {
      success: true,
      data: {
        total: keys.length,
        items: keys
      }
    });
    return true;
  }

  // POST /api/auth/keys/:id/revoke - Revoke Key Permanently
  const revokeMatch = pathname.match(/^\/api\/auth\/keys\/([^/]+)\/revoke$/);
  if (method === 'POST' && revokeMatch) {
    const keyId = revokeMatch[1];
    const auth = authenticateRequest(req, 'admin');
    if (!auth.valid) {
      sendResponse(res, auth.statusCode || 401, {
        success: false,
        error: { code: auth.errorCode, message: auth.message }
      });
      return true;
    }

    const revoked = apiKeyStore.revokeKey(keyId);
    if (!revoked.success) {
      sendResponse(res, 404, {
        success: false,
        error: { code: 'NOT_FOUND', message: `API Key with ID "${keyId}" not found.` }
      });
      return true;
    }

    sendResponse(res, 200, {
      success: true,
      data: {
        message: `API Key "${revoked.key?.name}" has been revoked permanently.`,
        key: revoked.key
      }
    });
    return true;
  }

  // DELETE /api/auth/keys/:id - Delete Key Record
  const deleteKeyMatch = pathname.match(/^\/api\/auth\/keys\/([^/]+)$/);
  if (method === 'DELETE' && deleteKeyMatch) {
    const keyId = deleteKeyMatch[1];
    const auth = authenticateRequest(req, 'admin');
    if (!auth.valid) {
      sendResponse(res, auth.statusCode || 401, {
        success: false,
        error: { code: auth.errorCode, message: auth.message }
      });
      return true;
    }

    const deleted = apiKeyStore.deleteKey(keyId);
    if (!deleted) {
      sendResponse(res, 404, {
        success: false,
        error: { code: 'NOT_FOUND', message: `API Key with ID "${keyId}" not found.` }
      });
      return true;
    }

    sendResponse(res, 200, {
      success: true,
      data: { id: keyId, deleted: true, message: `API Key record deleted.` }
    });
    return true;
  }

  // ----------------------------------------------------
  // GENERAL AUTHENTICATION MIDDLEWARE FOR BUSINESS APIS
  // (Internal web app routes like /api/audio and /api/gemini/generate are exempt)
  // ----------------------------------------------------
  const isInternalAppRoute = pathname.startsWith('/api/audio') || 
                             pathname.startsWith('/api/gemini') || 
                             pathname === '/api/gemini/generate' ||
                             pathname === '/api/meetings/generate';

  if (!isInternalAppRoute) {
    const requiredScope: ApiKeyScope = (method === 'GET') ? 'read' : 'write';
    const auth = authenticateRequest(req, requiredScope);
    if (!auth.valid) {
      sendResponse(res, auth.statusCode || 401, {
        success: false,
        error: {
          code: auth.errorCode,
          message: auth.message
        }
      });
      return true;
    }
  }

  try {
    // ----------------------------------------------------
    // WEBHOOK MANAGEMENT ENDPOINTS
    // ----------------------------------------------------

    // GET /api/webhooks - List all registered webhooks
    if (method === 'GET' && pathname === '/api/webhooks') {
      const webhooks = webhookStore.getAll();
      sendResponse(res, 200, {
        success: true,
        data: {
          total: webhooks.length,
          items: webhooks
        }
      });
      return true;
    }

    // POST /api/webhooks - Register a Webhook URL
    if (method === 'POST' && pathname === '/api/webhooks') {
      const rawBody = await readJsonBody(req);
      const parseResult = RegisterWebhookSchema.safeParse(rawBody);

      if (!parseResult.success) {
        sendResponse(res, 400, {
          success: false,
          error: {
            code: 'VALIDATION_ERROR',
            message: 'Invalid webhook registration data',
            details: parseResult.error.format()
          }
        });
        return true;
      }

      const { name, url, secret, events, isActive } = parseResult.data;

      // Safe URL validation to prevent SSRF
      const urlCheck = validateWebhookUrl(url);
      if (!urlCheck.isValid) {
        sendResponse(res, 400, {
          success: false,
          error: {
            code: 'INVALID_URL',
            message: urlCheck.error
          }
        });
        return true;
      }

      const webhookId = `wh_${Date.now()}_${crypto.randomBytes(4).toString('hex')}`;
      const signingSecret = secret?.trim() || `whsec_${crypto.randomBytes(24).toString('hex')}`;

      const newWebhook: RegisteredWebhook = {
        id: webhookId,
        name: name.trim(),
        url: urlCheck.sanitizedUrl!,
        secret: signingSecret,
        events,
        isActive,
        createdAt: new Date().toISOString(),
        updatedAt: new Date().toISOString()
      };

      const created = webhookStore.create(newWebhook);
      sendResponse(res, 201, {
        success: true,
        data: created
      });
      return true;
    }

    // GET /api/webhook-deliveries - List delivery logs
    if (method === 'GET' && (pathname === '/api/webhook-deliveries' || pathname === '/api/webhooks/deliveries')) {
      const limit = params.has('limit') ? parseInt(params.get('limit')!, 10) : 50;
      const event = params.get('event') as WebhookEvent || undefined;
      const webhookId = params.get('webhookId') || undefined;

      const deliveries = webhookStore.getDeliveries({ webhookId, event, limit });
      sendResponse(res, 200, {
        success: true,
        data: {
          total: deliveries.length,
          items: deliveries
        }
      });
      return true;
    }

    // POST /api/webhooks/:id/test - Send immediate test event
    const testWebhookMatch = pathname.match(/^\/api\/webhooks\/([^/]+)\/test$/);
    if (method === 'POST' && testWebhookMatch) {
      const webhookId = testWebhookMatch[1];
      const webhook = webhookStore.getById(webhookId);

      if (!webhook) {
        sendResponse(res, 404, {
          success: false,
          error: { code: 'NOT_FOUND', message: `Webhook "${webhookId}" not found.` }
        });
        return true;
      }

      const deliveryRecord = await dispatchWebhookTest(webhook);
      sendResponse(res, deliveryRecord.status === 'success' ? 200 : 502, {
        success: deliveryRecord.status === 'success',
        data: deliveryRecord
      });
      return true;
    }

    // GET /api/webhooks/:id/deliveries - Specific webhook delivery history
    const webhookDeliveriesMatch = pathname.match(/^\/api\/webhooks\/([^/]+)\/deliveries$/);
    if (method === 'GET' && webhookDeliveriesMatch) {
      const webhookId = webhookDeliveriesMatch[1];
      const webhook = webhookStore.getById(webhookId);

      if (!webhook) {
        sendResponse(res, 404, {
          success: false,
          error: { code: 'NOT_FOUND', message: `Webhook "${webhookId}" not found.` }
        });
        return true;
      }

      const deliveries = webhookStore.getDeliveries({ webhookId });
      sendResponse(res, 200, {
        success: true,
        data: {
          webhookId,
          webhookName: webhook.name,
          total: deliveries.length,
          items: deliveries
        }
      });
      return true;
    }

    // GET /api/webhooks/:id - Single webhook retrieval
    const singleWebhookMatch = pathname.match(/^\/api\/webhooks\/([^/]+)$/);
    if (method === 'GET' && singleWebhookMatch) {
      const webhookId = singleWebhookMatch[1];
      const webhook = webhookStore.getById(webhookId);

      if (!webhook) {
        sendResponse(res, 404, {
          success: false,
          error: { code: 'NOT_FOUND', message: `Webhook "${webhookId}" not found.` }
        });
        return true;
      }

      sendResponse(res, 200, {
        success: true,
        data: webhook
      });
      return true;
    }

    // PATCH /api/webhooks/:id - Update Webhook
    if (method === 'PATCH' && singleWebhookMatch) {
      const webhookId = singleWebhookMatch[1];
      const rawBody = await readJsonBody(req);
      const parseResult = UpdateWebhookSchema.safeParse(rawBody);

      if (!parseResult.success) {
        sendResponse(res, 400, {
          success: false,
          error: {
            code: 'VALIDATION_ERROR',
            message: 'Invalid webhook update payload',
            details: parseResult.error.format()
          }
        });
        return true;
      }

      // If URL is being updated, validate SSRF
      if (parseResult.data.url) {
        const urlCheck = validateWebhookUrl(parseResult.data.url);
        if (!urlCheck.isValid) {
          sendResponse(res, 400, {
            success: false,
            error: { code: 'INVALID_URL', message: urlCheck.error }
          });
          return true;
        }
        parseResult.data.url = urlCheck.sanitizedUrl;
      }

      const updated = webhookStore.update(webhookId, parseResult.data);
      if (!updated) {
        sendResponse(res, 404, {
          success: false,
          error: { code: 'NOT_FOUND', message: `Webhook "${webhookId}" not found.` }
        });
        return true;
      }

      sendResponse(res, 200, {
        success: true,
        data: updated
      });
      return true;
    }

    // DELETE /api/webhooks/:id - Delete Webhook
    if (method === 'DELETE' && singleWebhookMatch) {
      const webhookId = singleWebhookMatch[1];
      const deleted = webhookStore.delete(webhookId);

      if (!deleted) {
        sendResponse(res, 404, {
          success: false,
          error: { code: 'NOT_FOUND', message: `Webhook "${webhookId}" not found.` }
        });
        return true;
      }

      sendResponse(res, 200, {
        success: true,
        data: { id: webhookId, deleted: true, message: `Webhook "${webhookId}" deleted.` }
      });
      return true;
    }

    // ----------------------------------------------------
    // GET /api/meetings - List meetings (search, tags, pagination)
    // ----------------------------------------------------
    if (method === 'GET' && pathname === '/api/meetings') {
      const search = params.get('search') || undefined;
      const tag = params.get('tag') || undefined;
      const limit = params.has('limit') ? parseInt(params.get('limit')!, 10) : 50;
      const offset = params.has('offset') ? parseInt(params.get('offset')!, 10) : 0;

      const { items, total } = meetingStore.getAll({ search, tag, limit, offset });
      sendResponse(res, 200, {
        success: true,
        data: {
          items,
          pagination: {
            total,
            limit,
            offset,
            hasMore: offset + items.length < total
          }
        }
      });
      return true;
    }

    // ----------------------------------------------------
    // POST /api/meetings/generate - Generate from Transcript with Gemini & Trigger Webhooks
    // ----------------------------------------------------
    if (method === 'POST' && (pathname === '/api/meetings/generate' || pathname === '/api/gemini/generate')) {
      const rawBody = await readJsonBody(req);
      const parseResult = GenerateMeetingSchema.safeParse(rawBody);

      if (!parseResult.success) {
        sendResponse(res, 400, {
          success: false,
          error: {
            code: 'VALIDATION_ERROR',
            message: 'Invalid request payload for generation',
            details: parseResult.error.format()
          }
        });
        return true;
      }

      const { transcript, audioBase64, audioMimeType, title, duration, save, model } = parseResult.data;
      const genResult = await generateMeetingMinutesServer({ 
        transcript, 
        audioBase64, 
        audioMimeType, 
        title, 
        model 
      });

      if (!genResult.success) {
        const code = genResult.error?.code;
        const statusCode = code === 'MISSING_API_KEY' ? 500 :
                           code === 'INVALID_INPUT' || code === 'INVALID_TRANSCRIPT' ? 400 :
                           code === 'INVALID_API_KEY' ? 401 :
                           code === 'RATE_LIMIT_EXCEEDED' ? 429 : 502;
        sendResponse(res, statusCode, genResult);
        return true;
      }

      const aiData = genResult.data!;
      let stored: StoredMeeting | undefined;

      if (save) {
        const estDuration = duration || (transcript 
          ? `${Math.max(15, Math.round(transcript.split(/\s+/).length / 130))} mins`
          : '30 mins');

        const newMeeting: StoredMeeting = {
          id: `meet-${Date.now()}-${Math.random().toString(36).substring(2, 6)}`,
          title: aiData.title,
          date: new Date().toISOString().split('T')[0],
          duration: estDuration,
          attendees: aiData.attendees.length > 0 ? aiData.attendees : ['Identified Speakers'],
          tags: aiData.tags.length > 0 ? aiData.tags : ['Generated'],
          transcript: transcript ? transcript.trim() : `[Multimodal Audio Analysis: ${aiData.title}]`,
          summary: aiData.summary,
          keyPoints: aiData.keyPoints,
          decisions: aiData.decisions.map((d, i) => ({
            id: d.id || `dec-${Date.now()}-${i}`,
            decision: d.decision,
            rationale: d.rationale,
            impact: d.impact
          })),
          actionItems: aiData.actionItems.map((a, i) => ({
            id: a.id || `act-${Date.now()}-${i}`,
            meetingId: '',
            task: a.task,
            assignee: a.assignee,
            deadline: a.deadline,
            priority: a.priority,
            status: a.status || 'pending'
          })),
          createdAt: new Date().toISOString(),
          updatedAt: new Date().toISOString(),
          providerUsed: 'gemini'
        };

        newMeeting.actionItems.forEach(a => { a.meetingId = newMeeting.id; });
        stored = meetingStore.create(newMeeting);

        // ASYNCHRONOUSLY DISPATCH WEBHOOKS TO REGISTERED SUBSCRIBERS
        dispatchMeetingGenerated(stored).catch(err => console.error('[Webhook Dispatch Error]', err));
        dispatchActionItemsExtracted(stored).catch(err => console.error('[Webhook Dispatch Error]', err));
      }

      sendResponse(res, save ? 201 : 200, {
        success: true,
        data: stored || aiData
      });
      return true;
    }

    // ----------------------------------------------------
    // POST /api/audio/upload - Large Media Upload (Supports up to 5 GB)
    // ----------------------------------------------------
    if (method === 'POST' && pathname === '/api/audio/upload') {
      const MAX_UPLOAD_SIZE = 5 * 1024 * 1024 * 1024; // 5 GB
      const contentLengthHeader = req.headers['content-length'];
      const contentLength = contentLengthHeader ? parseInt(contentLengthHeader, 10) : 0;

      if (contentLength > MAX_UPLOAD_SIZE) {
        sendResponse(res, 413, {
          success: false,
          error: {
            code: 'PAYLOAD_TOO_LARGE',
            message: 'File size exceeds maximum allowed upload limit of 5GB.'
          }
        });
        return true;
      }

      const rawFilename = (req.headers['x-filename'] as string) || 'meeting-recording.mp3';
      const decodedFilename = decodeURIComponent(rawFilename);
      const safeFilename = decodedFilename.replace(/[^a-zA-Z0-9_.-]/g, '_');
      const fileId = `up_${Date.now()}_${crypto.randomBytes(4).toString('hex')}`;
      
      const uploadsDir = path.join(process.cwd(), 'data', 'uploads');
      if (!fs.existsSync(uploadsDir)) {
        fs.mkdirSync(uploadsDir, { recursive: true });
      }

      const filePath = path.join(uploadsDir, `${fileId}_${safeFilename}`);
      const writeStream = fs.createWriteStream(filePath);

      let bytesReceived = 0;
      let isAborted = false;

      req.on('data', chunk => {
        bytesReceived += chunk.length;
        if (bytesReceived > MAX_UPLOAD_SIZE) {
          isAborted = true;
          writeStream.destroy();
          try { if (fs.existsSync(filePath)) fs.unlinkSync(filePath); } catch {}
          sendResponse(res, 413, {
            success: false,
            error: {
              code: 'PAYLOAD_TOO_LARGE',
              message: 'Streaming upload exceeded 5GB limit.'
            }
          });
        }
      });

      req.on('error', err => {
        writeStream.destroy();
        try { if (fs.existsSync(filePath)) fs.unlinkSync(filePath); } catch {}
        sendResponse(res, 500, {
          success: false,
          error: { code: 'UPLOAD_STREAM_ERROR', message: err.message }
        });
      });

      req.pipe(writeStream);

      return new Promise((resolve) => {
        writeStream.on('finish', () => {
          if (isAborted) {
            resolve(true);
            return;
          }

          const formatSize = (bytes: number) => {
            if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
            if (bytes < 1024 * 1024 * 1024) return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
            return `${(bytes / (1024 * 1024 * 1024)).toFixed(2)} GB`;
          };

          sendResponse(res, 201, {
            success: true,
            data: {
              fileId,
              filename: safeFilename,
              sizeBytes: bytesReceived,
              formattedSize: formatSize(bytesReceived),
              mimeType: req.headers['content-type'] || 'audio/mp3',
              status: 'ready'
            }
          });
          resolve(true);
        });

        writeStream.on('error', err => {
          sendResponse(res, 500, {
            success: false,
            error: { code: 'WRITE_ERROR', message: err.message }
          });
          resolve(true);
        });
      });
    }

    // ----------------------------------------------------
    // POST /api/audio/process - Process Large Audio/Video via Gemini File API
    // ----------------------------------------------------
    if (method === 'POST' && pathname === '/api/audio/process') {
      const rawBody = await readJsonBody(req);
      const { fileId, filename, mimeType, title, duration } = rawBody;

      if (!fileId || !filename) {
        sendResponse(res, 400, {
          success: false,
          error: { code: 'MISSING_FIELDS', message: 'fileId and filename are required.' }
        });
        return true;
      }

      const uploadsDir = path.join(process.cwd(), 'data', 'uploads');
      const safeFilename = filename.replace(/[^a-zA-Z0-9_.-]/g, '_');
      const filePath = path.join(uploadsDir, `${fileId}_${safeFilename}`);

      if (!fs.existsSync(filePath)) {
        sendResponse(res, 404, {
          success: false,
          error: { code: 'FILE_NOT_FOUND', message: 'Uploaded file not found on server.' }
        });
        return true;
      }

      const genResult = await generateMeetingFromAudioFileServer({
        filePath,
        mimeType: mimeType || 'audio/mp3',
        title: title || safeFilename
      });

      // Clean up temporary upload file to conserve server disk space
      try {
        fs.unlinkSync(filePath);
      } catch (cleanErr) {
        console.warn('[Upload Cleanup Warning]', cleanErr);
      }

      if (!genResult.success || !genResult.data) {
        const status = genResult.error?.code === 'RATE_LIMIT_EXCEEDED' ? 429 : 502;
        sendResponse(res, status, {
          success: false,
          error: genResult.error || { code: 'PROCESSING_ERROR', message: 'Failed to process audio.' }
        });
        return true;
      }

      const aiData = genResult.data;
      const meetingId = `meet-${Date.now()}-${Math.random().toString(36).substring(2, 6)}`;

      const newMeeting: StoredMeeting = {
        id: meetingId,
        title: aiData.title || title || safeFilename,
        date: new Date().toISOString().split('T')[0],
        duration: duration || 'Recorded Session',
        attendees: aiData.attendees,
        tags: aiData.tags,
        summary: aiData.summary,
        keyPoints: aiData.keyPoints,
        decisions: aiData.decisions.map((d: any, i: number) => ({
          id: d.id || `dec-${Date.now()}-${i}`,
          decision: d.decision,
          rationale: d.rationale,
          impact: d.impact
        })),
        actionItems: aiData.actionItems.map((a: any, i: number) => ({
          id: a.id || `act-${Date.now()}-${i}`,
          meetingId,
          task: a.task,
          assignee: a.assignee,
          deadline: a.deadline,
          priority: a.priority,
          status: a.status
        })),
        createdAt: new Date().toISOString(),
        updatedAt: new Date().toISOString(),
        providerUsed: 'gemini-multimodal'
      };

      const stored = meetingStore.create(newMeeting);

      // Webhook dispatch
      dispatchMeetingGenerated(stored).catch(err => console.error('[Webhook Dispatch Error]', err));
      dispatchActionItemsExtracted(stored).catch(err => console.error('[Webhook Dispatch Error]', err));

      sendResponse(res, 201, {
        success: true,
        data: stored
      });
      return true;
    }

    // ----------------------------------------------------
    // POST /api/meetings - Direct Manual Meeting Creation & Webhooks
    // ----------------------------------------------------
    if (method === 'POST' && pathname === '/api/meetings') {
      const rawBody = await readJsonBody(req);
      const parseResult = CreateMeetingSchema.safeParse(rawBody);

      if (!parseResult.success) {
        sendResponse(res, 400, {
          success: false,
          error: {
            code: 'VALIDATION_ERROR',
            message: 'Invalid meeting payload',
            details: parseResult.error.format()
          }
        });
        return true;
      }

      const data = parseResult.data;
      const meetingId = `meet-${Date.now()}-${Math.random().toString(36).substring(2, 6)}`;

      const newMeeting: StoredMeeting = {
        id: meetingId,
        title: data.title,
        date: data.date || new Date().toISOString().split('T')[0],
        duration: data.duration || '30 mins',
        attendees: data.attendees,
        tags: data.tags,
        transcript: data.transcript,
        summary: data.summary,
        keyPoints: data.keyPoints,
        decisions: data.decisions.map((d, i) => ({
          id: d.id || `dec-${Date.now()}-${i}`,
          decision: d.decision,
          rationale: d.rationale,
          impact: d.impact
        })),
        actionItems: data.actionItems.map((a, i) => ({
          id: a.id || `act-${Date.now()}-${i}`,
          meetingId,
          task: a.task,
          assignee: a.assignee || null,
          deadline: a.deadline || null,
          priority: a.priority,
          status: a.status
        })),
        createdAt: new Date().toISOString(),
        updatedAt: new Date().toISOString(),
        providerUsed: 'manual'
      };

      const created = meetingStore.create(newMeeting);

      // ASYNCHRONOUSLY DISPATCH WEBHOOKS
      dispatchMeetingGenerated(created).catch(err => console.error('[Webhook Dispatch Error]', err));
      dispatchActionItemsExtracted(created).catch(err => console.error('[Webhook Dispatch Error]', err));

      sendResponse(res, 201, {
        success: true,
        data: created
      });
      return true;
    }

    // ----------------------------------------------------
    // GET /api/action-items - Global Action Items list
    // ----------------------------------------------------
    if (method === 'GET' && pathname === '/api/action-items') {
      const status = params.get('status') || undefined;
      const priority = params.get('priority') || undefined;
      const assignee = params.get('assignee') || undefined;

      const actionItems = meetingStore.getActionItems({ status, priority, assignee });
      sendResponse(res, 200, {
        success: true,
        data: {
          total: actionItems.length,
          items: actionItems
        }
      });
      return true;
    }

    // ----------------------------------------------------
    // PATCH /api/action-items/:actionId - Global Action Item update
    // ----------------------------------------------------
    const globalActionMatch = pathname.match(/^\/api\/action-items\/([^/]+)$/);
    if (method === 'PATCH' && globalActionMatch) {
      const actionId = globalActionMatch[1];
      const rawBody = await readJsonBody(req);
      const parseResult = UpdateActionItemSchema.safeParse(rawBody);

      if (!parseResult.success) {
        sendResponse(res, 400, {
          success: false,
          error: {
            code: 'VALIDATION_ERROR',
            message: 'Invalid action item update payload',
            details: parseResult.error.format()
          }
        });
        return true;
      }

      const updated = meetingStore.updateActionItem(actionId, undefined, parseResult.data);
      if (!updated) {
        sendResponse(res, 404, {
          success: false,
          error: {
            code: 'NOT_FOUND',
            message: `Action item with ID "${actionId}" not found.`
          }
        });
        return true;
      }

      sendResponse(res, 200, {
        success: true,
        data: updated
      });
      return true;
    }

    // ----------------------------------------------------
    // GET /api/meetings/:id/action-items - Specific meeting action items
    // ----------------------------------------------------
    const meetingActionItemsMatch = pathname.match(/^\/api\/meetings\/([^/]+)\/action-items$/);
    if (method === 'GET' && meetingActionItemsMatch) {
      const meetingId = meetingActionItemsMatch[1];
      const meeting = meetingStore.getById(meetingId);

      if (!meeting) {
        sendResponse(res, 404, {
          success: false,
          error: {
            code: 'NOT_FOUND',
            message: `Meeting with ID "${meetingId}" not found.`
          }
        });
        return true;
      }

      sendResponse(res, 200, {
        success: true,
        data: {
          meetingId,
          meetingTitle: meeting.title,
          total: meeting.actionItems.length,
          items: meeting.actionItems
        }
      });
      return true;
    }

    // ----------------------------------------------------
    // PATCH /api/meetings/:id/action-items/:actionId - Update Action Item in Meeting
    // ----------------------------------------------------
    const specificActionMatch = pathname.match(/^\/api\/meetings\/([^/]+)\/action-items\/([^/]+)$/);
    if (method === 'PATCH' && specificActionMatch) {
      const meetingId = specificActionMatch[1];
      const actionId = specificActionMatch[2];
      const rawBody = await readJsonBody(req);
      const parseResult = UpdateActionItemSchema.safeParse(rawBody);

      if (!parseResult.success) {
        sendResponse(res, 400, {
          success: false,
          error: {
            code: 'VALIDATION_ERROR',
            message: 'Invalid action item update payload',
            details: parseResult.error.format()
          }
        });
        return true;
      }

      const updated = meetingStore.updateActionItem(actionId, meetingId, parseResult.data);
      if (!updated) {
        sendResponse(res, 404, {
          success: false,
          error: {
            code: 'NOT_FOUND',
            message: `Action item "${actionId}" not found in meeting "${meetingId}".`
          }
        });
        return true;
      }

      sendResponse(res, 200, {
        success: true,
        data: updated
      });
      return true;
    }

    // ----------------------------------------------------
    // GET /api/meetings/export - Bulk Export (format=json|csv)
    // ----------------------------------------------------
    if (method === 'GET' && pathname === '/api/meetings/export') {
      const format = (params.get('format') || 'json').toLowerCase();
      const { items } = meetingStore.getAll({ limit: 1000 });

      if (format === 'csv') {
        const csvData = exportMeetingsToCsv(items);
        res.statusCode = 200;
        res.setHeader('Content-Type', 'text/csv; charset=utf-8');
        res.setHeader('Content-Disposition', 'attachment; filename="meetings-export.csv"');
        res.end(csvData);
        return true;
      }

      // Default JSON export
      res.statusCode = 200;
      res.setHeader('Content-Type', 'application/json');
      res.setHeader('Content-Disposition', 'attachment; filename="meetings-export.json"');
      res.end(JSON.stringify({
        success: true,
        exportedAt: new Date().toISOString(),
        total: items.length,
        data: items
      }, null, 2));
      return true;
    }

    // ----------------------------------------------------
    // GET /api/meetings/:id/export - Single Meeting Export (format=markdown|json|csv)
    // ----------------------------------------------------
    const exportMeetingMatch = pathname.match(/^\/api\/meetings\/([^/]+)\/export$/);
    if (method === 'GET' && exportMeetingMatch) {
      const meetingId = exportMeetingMatch[1];
      const meeting = meetingStore.getById(meetingId);

      if (!meeting) {
        sendResponse(res, 404, {
          success: false,
          error: {
            code: 'NOT_FOUND',
            message: `Meeting with ID "${meetingId}" not found for export.`
          }
        });
        return true;
      }

      const format = (params.get('format') || 'markdown').toLowerCase();
      const safeTitle = (meeting.title || 'meeting').replace(/[^a-zA-Z0-9_-]/g, '_').toLowerCase();

      if (format === 'markdown' || format === 'md') {
        const md = exportMeetingToMarkdown(meeting);
        res.statusCode = 200;
        res.setHeader('Content-Type', 'text/markdown; charset=utf-8');
        res.setHeader('Content-Disposition', `attachment; filename="${safeTitle}.md"`);
        res.end(md);
        return true;
      }

      if (format === 'csv') {
        const csv = exportMeetingActionItemsCsv(meeting);
        res.statusCode = 200;
        res.setHeader('Content-Type', 'text/csv; charset=utf-8');
        res.setHeader('Content-Disposition', `attachment; filename="${safeTitle}-actions.csv"`);
        res.end(csv);
        return true;
      }

      // Default JSON export
      res.statusCode = 200;
      res.setHeader('Content-Type', 'application/json');
      res.setHeader('Content-Disposition', `attachment; filename="${safeTitle}.json"`);
      res.end(JSON.stringify({
        success: true,
        exportedAt: new Date().toISOString(),
        data: meeting
      }, null, 2));
      return true;
    }

    // ----------------------------------------------------
    // GET /api/meetings/:id - Single meeting retrieval
    // ----------------------------------------------------
    const singleMeetingMatch = pathname.match(/^\/api\/meetings\/([^/]+)$/);
    if (method === 'GET' && singleMeetingMatch) {
      const meetingId = singleMeetingMatch[1];
      const meeting = meetingStore.getById(meetingId);

      if (!meeting) {
        sendResponse(res, 404, {
          success: false,
          error: {
            code: 'NOT_FOUND',
            message: `Meeting with ID "${meetingId}" not found.`
          }
        });
        return true;
      }

      sendResponse(res, 200, {
        success: true,
        data: meeting
      });
      return true;
    }

    // ----------------------------------------------------
    // DELETE /api/meetings/:id - Delete Meeting
    // ----------------------------------------------------
    if (method === 'DELETE' && singleMeetingMatch) {
      const meetingId = singleMeetingMatch[1];
      const deleted = meetingStore.delete(meetingId);

      if (!deleted) {
        sendResponse(res, 404, {
          success: false,
          error: {
            code: 'NOT_FOUND',
            message: `Meeting with ID "${meetingId}" not found.`
          }
        });
        return true;
      }

      sendResponse(res, 200, {
        success: true,
        data: {
          id: meetingId,
          deleted: true,
          message: `Meeting "${meetingId}" has been deleted.`
        }
      });
      return true;
    }

    // Unmatched API route
    sendResponse(res, 404, {
      success: false,
      error: {
        code: 'ROUTE_NOT_FOUND',
        message: `Endpoint ${method} ${pathname} not found.`
      }
    });
    return true;
  } catch (err: any) {
    console.error('[REST API Error]', err);
    sendResponse(res, 500, {
      success: false,
      error: {
        code: 'INTERNAL_SERVER_ERROR',
        message: err.message || 'An unexpected server error occurred.'
      }
    });
    return true;
  }
}

import { IncomingMessage, ServerResponse } from 'http';
import { generateMeetingMinutesServer, checkGeminiServerHealth } from './geminiService';

/**
 * Helper to read raw JSON body from IncomingMessage.
 */
function readJsonBody(req: IncomingMessage): Promise<any> {
  return new Promise((resolve, reject) => {
    let data = '';
    req.on('data', chunk => {
      data += chunk;
      // Protect against overly large payloads (> 10MB)
      if (data.length > 10 * 1024 * 1024) {
        reject(new Error('Payload too large'));
      }
    });
    req.on('end', () => {
      if (!data.trim()) {
        resolve({});
        return;
      }
      try {
        resolve(JSON.parse(data));
      } catch (e) {
        reject(new Error('Invalid JSON payload in request body'));
      }
    });
    req.on('error', err => reject(err));
  });
}

/**
 * Helper to send JSON responses with appropriate headers and status.
 */
function sendJson(res: ServerResponse, statusCode: number, data: any) {
  res.statusCode = statusCode;
  res.setHeader('Content-Type', 'application/json');
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Methods', 'GET, POST, OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type, Authorization');
  res.end(JSON.stringify(data));
}

/**
 * HTTP Middleware handler for Server-Side Gemini API.
 */
export async function handleGeminiApiRequest(
  req: IncomingMessage,
  res: ServerResponse,
  next?: () => void
): Promise<boolean> {
  const url = req.url || '';

  // Handle CORS preflight
  if (req.method === 'OPTIONS') {
    sendJson(res, 204, {});
    return true;
  }

  // Route: GET /api/gemini/health
  if (req.method === 'GET' && (url === '/api/gemini/health' || url.startsWith('/api/gemini/health?'))) {
    try {
      const health = await checkGeminiServerHealth();
      sendJson(res, health.reachable ? 200 : (health.configured ? 502 : 200), health);
    } catch (err: any) {
      sendJson(res, 500, { configured: false, reachable: false, message: err.message });
    }
    return true;
  }

  // Route: POST /api/gemini/generate
  if (req.method === 'POST' && (url === '/api/gemini/generate' || url.startsWith('/api/gemini/generate?'))) {
    try {
      const body = await readJsonBody(req);
      const { transcript, title, model } = body;

      if (!transcript || typeof transcript !== 'string') {
        sendJson(res, 400, {
          success: false,
          error: {
            code: 'INVALID_REQUEST',
            message: 'A valid "transcript" string field is required in JSON body.'
          }
        });
        return true;
      }

      const result = await generateMeetingMinutesServer({
        transcript,
        title,
        model
      });

      if (!result.success) {
        const statusCode = result.error?.code === 'MISSING_API_KEY' ? 500 :
                           result.error?.code === 'INVALID_TRANSCRIPT' ? 400 :
                           result.error?.code === 'INVALID_API_KEY' ? 401 :
                           result.error?.code === 'RATE_LIMIT_EXCEEDED' ? 429 : 502;
        sendJson(res, statusCode, result);
        return true;
      }

      sendJson(res, 200, result);
      return true;
    } catch (err: any) {
      sendJson(res, 500, {
        success: false,
        error: {
          code: 'SERVER_INTERNAL_ERROR',
          message: err.message || 'An internal server error occurred.'
        }
      });
      return true;
    }
  }

  if (next) {
    next();
  }
  return false;
}

import type { IncomingMessage, ServerResponse } from 'http';
import { handleRestApi } from '../server/restRouter.js';

/**
 * Vercel Serverless Function entry point.
 * Bridges incoming Vercel/Node HTTP requests directly to MinuteCraft's REST router.
 */
export default async function handler(req: IncomingMessage, res: ServerResponse) {
  try {
    const handled = await handleRestApi(req, res);
    if (!handled && !res.writableEnded) {
      res.statusCode = 404;
      res.setHeader('Content-Type', 'application/json');
      res.end(JSON.stringify({
        success: false,
        error: {
          code: 'ROUTE_NOT_FOUND',
          message: `The requested endpoint ${req.method} ${req.url} was not found on this MinuteCraft deployment.`
        }
      }));
    }
  } catch (err: any) {
    if (!res.writableEnded) {
      res.statusCode = 500;
      res.setHeader('Content-Type', 'application/json');
      res.end(JSON.stringify({
        success: false,
        error: {
          code: 'SERVERLESS_FUNCTION_ERROR',
          message: err?.message || 'Internal serverless handler error'
        }
      }));
    }
  }
}

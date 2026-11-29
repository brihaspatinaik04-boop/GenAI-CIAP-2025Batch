import { IncomingMessage } from 'http';
import { apiKeyStore, ApiKeyScope, AuthValidationResult } from './apiKeyStore.js';

/**
 * Extracts raw API key from request headers.
 * Accepts:
 * - X-API-Key: <token>
 * - Authorization: Bearer <token>
 */
export function extractApiKey(req: IncomingMessage): string | null {
  // 1. Check x-api-key header (standard industry convention)
  const xApiKey = req.headers['x-api-key'];
  if (xApiKey) {
    return Array.isArray(xApiKey) ? xApiKey[0].trim() : xApiKey.trim();
  }

  // 2. Check Authorization Bearer header
  const authHeader = req.headers['authorization'];
  if (authHeader && authHeader.startsWith('Bearer ')) {
    return authHeader.slice(7).trim();
  }

  return null;
}

/**
 * Authenticates request against the cryptographic ApiKeyStore.
 * Enforces key existence, SHA-256 hash match, active status (rejects revoked with 403),
 * and permission scopes.
 */
export function authenticateRequest(
  req: IncomingMessage,
  requiredScope: ApiKeyScope = 'read'
): AuthValidationResult {
  const rawKey = extractApiKey(req);
  return apiKeyStore.authenticateKey(rawKey, requiredScope);
}

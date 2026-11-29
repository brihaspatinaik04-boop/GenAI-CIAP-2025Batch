import crypto from 'crypto';
import fs from 'fs';
import path from 'path';

export type ApiKeyScope = 'read' | 'write' | 'admin';
export type ApiKeyStatus = 'active' | 'revoked';

export interface StoredApiKey {
  id: string;
  name: string;
  keyHash: string; // SHA-256 cryptographic hash (raw key is NEVER stored)
  prefix: string; // First 12 characters for identification e.g. "mc_live_4a1b"
  maskedKey: string; // Display string e.g. "mc_live_4a1b••••••••••••7c9d"
  scopes: ApiKeyScope[];
  status: ApiKeyStatus;
  createdAt: string;
  lastUsedAt?: string;
  revokedAt?: string;
}

export interface GeneratedKeyResult {
  keyMetadata: Omit<StoredApiKey, 'keyHash'>;
  rawKey: string; // Only returned once upon creation!
}

export interface AuthValidationResult {
  valid: boolean;
  statusCode?: 401 | 403;
  errorCode?: 'UNAUTHORIZED_MISSING_KEY' | 'UNAUTHORIZED_INVALID_KEY' | 'FORBIDDEN_KEY_REVOKED' | 'FORBIDDEN_INSUFFICIENT_SCOPE';
  message?: string;
  key?: Omit<StoredApiKey, 'keyHash'>;
}

// On Vercel / AWS Lambda, the local filesystem is read-only except /tmp
const isServerless = Boolean(process.env.VERCEL || process.env.AWS_LAMBDA_FUNCTION_NAME);
const DATA_DIR = isServerless ? '/tmp' : path.resolve(process.cwd(), 'data');
const KEYS_FILE = path.join(DATA_DIR, 'api_keys.json');

class ApiKeyStore {
  private keys: StoredApiKey[] = [];

  constructor() {
    this.ensureDataFile();
    this.load();
    this.ensureDefaultKey();
  }

  private ensureDataFile() {
    if (!fs.existsSync(DATA_DIR)) {
      fs.mkdirSync(DATA_DIR, { recursive: true });
    }
    if (!fs.existsSync(KEYS_FILE)) {
      fs.writeFileSync(KEYS_FILE, JSON.stringify([], null, 2), 'utf-8');
    }
  }

  private load() {
    try {
      const content = fs.readFileSync(KEYS_FILE, 'utf-8');
      this.keys = JSON.parse(content);
    } catch {
      this.keys = [];
    }
  }

  private save() {
    try {
      fs.writeFileSync(KEYS_FILE, JSON.stringify(this.keys, null, 2), 'utf-8');
    } catch (err) {
      console.error('[ApiKeyStore] Failed to write API keys file:', err);
    }
  }

  /**
   * If API_SECRET_KEY is present in environment (e.g. legacy/seed secret),
   * securely hashes and stores it so backward compatibility works seamlessly without plaintext storage.
   */
  private ensureDefaultKey() {
    const envSecret = process.env.API_SECRET_KEY?.trim();
    if (envSecret && !this.keys.some(k => k.name === 'Default Server Secret')) {
      const hash = this.hashKey(envSecret);
      const prefix = envSecret.slice(0, 8);
      const masked = prefix + '••••••••' + envSecret.slice(-4);
      this.keys.push({
        id: 'key-default-server',
        name: 'Default Server Secret',
        keyHash: hash,
        prefix,
        maskedKey: masked,
        scopes: ['read', 'write', 'admin'],
        status: 'active',
        createdAt: new Date().toISOString()
      });
      this.save();
    }
  }

  /**
   * Cryptographically hashes an API key using SHA-256.
   */
  public hashKey(rawKey: string): string {
    return crypto.createHash('sha256').update(rawKey.trim()).digest('hex');
  }

  /**
   * Generates a new cryptographically secure high-entropy API key.
   * Format: mc_live_<64 hex characters>
   * Returns the raw key ONCE. Raw key is never written to disk or database.
   */
  public generateKey(name: string, scopes: ApiKeyScope[] = ['read', 'write']): GeneratedKeyResult {
    this.load();

    // 256 bits of cryptographic entropy
    const randomHex = crypto.randomBytes(32).toString('hex');
    const rawKey = `mc_live_${randomHex}`;
    const keyHash = this.hashKey(rawKey);

    const prefix = rawKey.slice(0, 12);
    const maskedKey = `${prefix}••••••••••••${rawKey.slice(-4)}`;
    const id = `key_${Date.now()}_${crypto.randomBytes(4).toString('hex')}`;

    const newKey: StoredApiKey = {
      id,
      name: name.trim(),
      keyHash,
      prefix,
      maskedKey,
      scopes,
      status: 'active',
      createdAt: new Date().toISOString()
    };

    this.keys.unshift(newKey);
    this.save();

    const { keyHash: _, ...safeMetadata } = newKey;

    return {
      keyMetadata: safeMetadata,
      rawKey // The one-time plaintext key for user to copy!
    };
  }

  /**
   * Lists all API keys.
   * Strictly omits keyHash so secrets are never exposed.
   */
  public listKeys(): Omit<StoredApiKey, 'keyHash'>[] {
    this.load();
    return this.keys.map(({ keyHash, ...safe }) => safe);
  }

  /**
   * Authenticates an incoming raw key and verifies scopes.
   * Returns appropriate status code (401 vs 403) and descriptive error code.
   */
  public authenticateKey(
    rawKey: string | undefined | null,
    requiredScope: ApiKeyScope = 'read'
  ): AuthValidationResult {
    if (!rawKey || !rawKey.trim()) {
      return {
        valid: false,
        statusCode: 401,
        errorCode: 'UNAUTHORIZED_MISSING_KEY',
        message: 'Missing API key. Please provide your key in the X-API-Key or Authorization header.'
      };
    }

    this.load();
    const incomingHash = this.hashKey(rawKey);
    const foundKey = this.keys.find(k => k.keyHash === incomingHash);

    // 1. Key not found -> 401 Unauthorized
    if (!foundKey) {
      return {
        valid: false,
        statusCode: 401,
        errorCode: 'UNAUTHORIZED_INVALID_KEY',
        message: 'Invalid API key. The provided key was not recognized.'
      };
    }

    // 2. Key is revoked -> 403 Forbidden
    if (foundKey.status === 'revoked') {
      return {
        valid: false,
        statusCode: 403,
        errorCode: 'FORBIDDEN_KEY_REVOKED',
        message: `API key "${foundKey.name}" (${foundKey.maskedKey}) was revoked on ${foundKey.revokedAt || 'earlier'} and is permanently disabled.`
      };
    }

    // 3. Insufficient scope -> 403 Forbidden
    if (requiredScope !== 'read') {
      const hasPermission = foundKey.scopes.includes('admin') || foundKey.scopes.includes(requiredScope);
      if (!hasPermission) {
        return {
          valid: false,
          statusCode: 403,
          errorCode: 'FORBIDDEN_INSUFFICIENT_SCOPE',
          message: `API key lacks required "${requiredScope}" permission. Permitted scopes: [${foundKey.scopes.join(', ')}].`
        };
      }
    }

    // Update lastUsedAt
    foundKey.lastUsedAt = new Date().toISOString();
    this.save();

    const { keyHash: _, ...safeKey } = foundKey;
    return {
      valid: true,
      key: safeKey
    };
  }

  /**
   * Revokes an API key permanently.
   */
  public revokeKey(id: string): { success: boolean; key?: Omit<StoredApiKey, 'keyHash'> } {
    this.load();
    const key = this.keys.find(k => k.id === id);
    if (!key) {
      return { success: false };
    }

    key.status = 'revoked';
    key.revokedAt = new Date().toISOString();
    this.save();

    const { keyHash: _, ...safeKey } = key;
    return { success: true, key: safeKey };
  }

  /**
   * Deletes an API key record permanently.
   */
  public deleteKey(id: string): boolean {
    this.load();
    const beforeCount = this.keys.length;
    this.keys = this.keys.filter(k => k.id !== id);
    const deleted = this.keys.length < beforeCount;
    if (deleted) {
      this.save();
    }
    return deleted;
  }
}

export const apiKeyStore = new ApiKeyStore();

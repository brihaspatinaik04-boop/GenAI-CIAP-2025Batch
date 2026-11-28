import { URL } from 'url';

export interface UrlValidationResult {
  isValid: boolean;
  error?: string;
  sanitizedUrl?: string;
}

// Blocklist for dangerous cloud metadata IPs and internal addresses
const DANGEROUS_HOSTS = [
  '169.254.169.254', // AWS/GCP/Azure link-local metadata
  'metadata.google.internal',
  '100.100.100.200', // Alibaba cloud metadata
  'fd00:ec2::254'
];

/**
 * Validates webhook URLs to prevent Server-Side Request Forgery (SSRF)
 * and protocol injection vulnerabilities.
 */
export function validateWebhookUrl(rawUrl: string): UrlValidationResult {
  if (!rawUrl || typeof rawUrl !== 'string') {
    return { isValid: false, error: 'Webhook URL cannot be empty.' };
  }

  let parsed: URL;
  try {
    parsed = new URL(rawUrl.trim());
  } catch {
    return { isValid: false, error: 'Invalid URL format. Must be an absolute URL e.g. https://example.com/webhook' };
  }

  // 1. Enforce HTTP/HTTPS protocols only
  if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
    return {
      isValid: false,
      error: `Invalid protocol "${parsed.protocol}". Webhooks only support HTTP and HTTPS.`
    };
  }

  // 2. Prevent credentials in URL (e.g. https://user:pass@host)
  if (parsed.username || parsed.password) {
    return {
      isValid: false,
      error: 'Webhook URLs must not include basic authentication user/password credentials.'
    };
  }

  const hostname = parsed.hostname.toLowerCase();

  // 3. Block cloud metadata endpoints
  if (DANGEROUS_HOSTS.includes(hostname)) {
    return {
      isValid: false,
      error: 'Security Error: Outbound requests to link-local and cloud metadata addresses are forbidden.'
    };
  }

  // 4. Validate port range
  if (parsed.port) {
    const portNum = parseInt(parsed.port, 10);
    if (isNaN(portNum) || portNum < 1 || portNum > 65535) {
      return { isValid: false, error: 'Port must be a valid number between 1 and 65535.' };
    }
  }

  return {
    isValid: true,
    sanitizedUrl: parsed.toString()
  };
}

import fs from 'fs';
import path from 'path';

const BASE_URL = process.env.TEST_API_URL || 'http://localhost:3000';

async function runAuthTestSuite() {
  console.log('=====================================================');
  console.log(' PRODUCTION API KEY AUTHENTICATION TEST SUITE');
  console.log(` Target Server: ${BASE_URL}`);
  console.log('=====================================================\n');

  let passed = 0;
  let failed = 0;

  function assert(condition: boolean, testName: string, detail?: string) {
    if (condition) {
      console.log(`[PASS] ${testName}`);
      passed++;
    } else {
      console.error(`[FAIL] ${testName}`);
      if (detail) console.error(`       Detail: ${detail}`);
      failed++;
    }
  }

  // ----------------------------------------------------
  // TEST 1: Missing API Key (401 Unauthorized)
  // ----------------------------------------------------
  console.log('--- TEST 1: Request with Missing API Key ---');
  {
    const res = await fetch(`${BASE_URL}/api/meetings`);
    const data = await res.json();
    assert(res.status === 401, 'Rejects missing API key with HTTP 401 Unauthorized');
    assert(data.error?.code === 'UNAUTHORIZED_MISSING_KEY', 'Returns error code UNAUTHORIZED_MISSING_KEY', data.error?.message);
  }

  // ----------------------------------------------------
  // TEST 2: Invalid API Key (401 Unauthorized)
  // ----------------------------------------------------
  console.log('\n--- TEST 2: Request with Invalid / Fake API Key ---');
  {
    const res = await fetch(`${BASE_URL}/api/meetings`, {
      headers: { 'X-API-Key': 'mc_live_fake_invalid_key_999999999999' }
    });
    const data = await res.json();
    assert(res.status === 401, 'Rejects invalid API key with HTTP 401 Unauthorized');
    assert(data.error?.code === 'UNAUTHORIZED_INVALID_KEY', 'Returns error code UNAUTHORIZED_INVALID_KEY', data.error?.message);
  }

  // ----------------------------------------------------
  // TEST 3: Generate New Key (One-Time Raw Secret Display)
  // ----------------------------------------------------
  console.log('\n--- TEST 3: Secure Key Generation & One-Time Display ---');
  let rawLiveKey = '';
  let generatedKeyId = '';
  {
    const createRes = await fetch(`${BASE_URL}/api/auth/keys`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'X-API-Key': 'minutecraft_sec_key_2026' // Admin key from .env
      },
      body: JSON.stringify({
        name: 'Automated Test API Key',
        scopes: ['read', 'write']
      })
    });

    const createData = await createRes.json();
    assert(createRes.status === 201, 'Generates new key with HTTP 201 Created');
    assert(typeof createData.data?.apiKey === 'string', 'Returns raw API key in creation payload');
    assert(createData.data?.apiKey.startsWith('mc_live_'), 'Key has standard "mc_live_" prefix');
    assert(createData.data?.apiKey.length >= 64, 'Key has 256 bits of cryptographic entropy');
    assert(typeof createData.data?.maskedKey === 'string', 'Returns masked key preview');
    assert(!createData.data?.keyHash, 'Strictly hides internal hash from response');

    rawLiveKey = createData.data.apiKey;
    generatedKeyId = createData.data.id;
  }

  // ----------------------------------------------------
  // TEST 4: Authenticate with Newly Generated Key via X-API-Key
  // ----------------------------------------------------
  console.log('\n--- TEST 4: Successful Request with Valid X-API-Key ---');
  {
    const res = await fetch(`${BASE_URL}/api/meetings?limit=5`, {
      headers: { 'X-API-Key': rawLiveKey }
    });
    const data = await res.json();
    assert(res.status === 200, 'Accepts valid active X-API-Key with HTTP 200 OK');
    assert(data.success === true, 'Returns meeting list successfully');
  }

  // ----------------------------------------------------
  // TEST 5: One-Time Key Protection (Keys list never returns secret)
  // ----------------------------------------------------
  console.log('\n--- TEST 5: Key Listing Leak Prevention Check ---');
  {
    const res = await fetch(`${BASE_URL}/api/auth/keys`, {
      headers: { 'X-API-Key': rawLiveKey }
    });
    const data = await res.json();
    assert(res.status === 200, 'Lists keys with HTTP 200 OK');

    const found = data.data?.items?.find((k: any) => k.id === generatedKeyId);
    assert(!!found, 'Key metadata found in list');
    assert(found.apiKey === undefined, 'Raw secret is NEVER returned in list endpoint');
    assert(found.keyHash === undefined, 'Hash is NEVER returned in list endpoint');
    assert(found.maskedKey.includes('••••'), 'Masked key format protects display');
  }

  // ----------------------------------------------------
  // TEST 6: Cryptographic Database Inspection
  // ----------------------------------------------------
  console.log('\n--- TEST 6: Zero-Plaintext Storage Verification ---');
  {
    const keysFilePath = path.resolve(process.cwd(), 'data/api_keys.json');
    const rawContent = fs.readFileSync(keysFilePath, 'utf-8');

    assert(!rawContent.includes(rawLiveKey), 'CRITICAL: Raw key secret is NOT stored anywhere in the database file');
    assert(rawContent.includes('keyHash'), 'Stores cryptographic SHA-256 keyHash instead of secret');
  }

  // ----------------------------------------------------
  // TEST 7: Scope Authorization Enforcement (Read-Only Key cannot Write)
  // ----------------------------------------------------
  console.log('\n--- TEST 7: Scope Authorization (Read-Only Key Forbidden to Write) ---');
  let readOnlyKey = '';
  {
    const createRes = await fetch(`${BASE_URL}/api/auth/keys`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'X-API-Key': 'minutecraft_sec_key_2026'
      },
      body: JSON.stringify({
        name: 'Read Only Auditor Key',
        scopes: ['read'] // strictly read
      })
    });

    const createData = await createRes.json();
    assert(createRes.status === 201, 'Creates read-only key with HTTP 201 Created');
    readOnlyKey = createData.data.apiKey;

    // 1. Verify read-only key CAN read
    const readRes = await fetch(`${BASE_URL}/api/meetings?limit=1`, {
      headers: { 'X-API-Key': readOnlyKey }
    });
    assert(readRes.status === 200, 'Read-only key successfully reads with HTTP 200 OK');

    // 2. Try to perform a write operation with read-only key
    const writeRes = await fetch(`${BASE_URL}/api/meetings`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'X-API-Key': readOnlyKey
      },
      body: JSON.stringify({
        title: 'Unauthorized Meeting',
        summary: 'Should be rejected'
      })
    });

    const writeData = await writeRes.json();
    assert(writeRes.status === 403, 'Rejects write operation with HTTP 403 Forbidden');
    assert(writeData.error?.code === 'FORBIDDEN_INSUFFICIENT_SCOPE', 'Returns FORBIDDEN_INSUFFICIENT_SCOPE error code');
  }

  // ----------------------------------------------------
  // TEST 8: Key Revocation & Revoked Key Rejection (403 Forbidden)
  // ----------------------------------------------------
  console.log('\n--- TEST 8: Key Revocation & Revoked Key Rejection ---');
  {
    // Revoke the key
    const revokeRes = await fetch(`${BASE_URL}/api/auth/keys/${generatedKeyId}/revoke`, {
      method: 'POST',
      headers: { 'X-API-Key': 'minutecraft_sec_key_2026' }
    });
    const revokeData = await revokeRes.json();
    assert(revokeRes.status === 200, 'Revokes key successfully with HTTP 200 OK');
    assert(revokeData.data?.key?.status === 'revoked', 'Key status updated to "revoked"');

    // Attempt to use revoked key
    const useRevokedRes = await fetch(`${BASE_URL}/api/meetings`, {
      headers: { 'X-API-Key': rawLiveKey }
    });
    const useRevokedData = await useRevokedRes.json();
    assert(useRevokedRes.status === 403, 'Rejects revoked key with HTTP 403 Forbidden');
    assert(useRevokedData.error?.code === 'FORBIDDEN_KEY_REVOKED', 'Returns FORBIDDEN_KEY_REVOKED error code');
  }

  console.log('\n=====================================================');
  console.log(` AUTHENTICATION TEST SUMMARY: ${passed} PASSED, ${failed} FAILED (${passed + failed} total)`);
  console.log('=====================================================');

  if (failed > 0) {
    process.exit(1);
  }
}

runAuthTestSuite().catch(err => {
  console.error('Fatal auth test error:', err);
  process.exit(1);
});

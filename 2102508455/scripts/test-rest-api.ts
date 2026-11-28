import dotenv from 'dotenv';
dotenv.config();

const BASE_URL = process.env.TEST_API_URL || 'http://localhost:3000';
const API_KEY = process.env.API_SECRET_KEY || 'minutecraft_sec_key_2026';

interface TestResult {
  endpoint: string;
  method: string;
  status: number;
  expectedStatus: number;
  passed: boolean;
  requestPreview?: any;
  responsePreview?: any;
  error?: string;
}

const results: TestResult[] = [];

async function callApi(
  endpoint: string,
  method: string = 'GET',
  body?: any,
  useAuth: boolean = true
): Promise<{ status: number; data: any; headers: Headers }> {
  const headers: Record<string, string> = {
    'Content-Type': 'application/json'
  };

  if (useAuth && API_KEY) {
    headers['Authorization'] = `Bearer ${API_KEY}`;
  }

  const res = await fetch(`${BASE_URL}${endpoint}`, {
    method,
    headers,
    body: body ? JSON.stringify(body) : undefined
  });

  const text = await res.text();
  let data: any;
  try {
    data = JSON.parse(text);
  } catch {
    data = text;
  }

  return { status: res.status, data, headers: res.headers };
}

function recordResult(
  name: string,
  method: string,
  endpoint: string,
  status: number,
  expectedStatus: number,
  request?: any,
  response?: any
) {
  const passed = status === expectedStatus;
  results.push({
    endpoint: `${method} ${endpoint}`,
    method,
    status,
    expectedStatus,
    passed,
    requestPreview: request,
    responsePreview: response
  });

  const tag = passed ? '[PASS]' : '[FAIL]';
  console.log(`${tag} ${method} ${endpoint} -> Status ${status} (expected ${expectedStatus})`);
  if (!passed) {
    console.error('      Detail:', JSON.stringify(response, null, 2));
  }
}

async function runRestApiTests() {
  console.log('=====================================================');
  console.log(' MINUTECRAFT AI - REST API ENDPOINTS TEST SUITE');
  console.log(` Target Server: ${BASE_URL}`);
  console.log('=====================================================\n');

  // 1. Health Check (Public, no auth)
  console.log('--- 1. Health Check Endpoint ---');
  {
    const res = await callApi('/api/health', 'GET', undefined, false);
    recordResult('Health check', 'GET', '/api/health', res.status, 200, null, res.data);
  }

  // 2. Authentication Enforcement Check
  console.log('\n--- 2. Authentication Security Verification ---');
  {
    // Calling protected endpoint without token
    const unauthRes = await callApi('/api/meetings', 'GET', undefined, false);
    recordResult('Reject missing token', 'GET', '/api/meetings', unauthRes.status, 401, null, unauthRes.data);

    // Calling with invalid token
    const fakeRes = await fetch(`${BASE_URL}/api/meetings`, {
      headers: { Authorization: 'Bearer invalid_secret_token_123' }
    });
    const fakeData = await fakeRes.json();
    recordResult('Reject invalid token', 'GET', '/api/meetings', fakeRes.status, 401, null, fakeData);
  }

  // 3. Meeting Listing
  console.log('\n--- 3. Meeting Listing ---');
  let firstMeetingId = '';
  {
    const res = await callApi('/api/meetings?limit=10', 'GET');
    recordResult('List meetings', 'GET', '/api/meetings?limit=10', res.status, 200, null, res.data);
    if (res.data?.data?.items?.length > 0) {
      firstMeetingId = res.data.data.items[0].id;
    }
  }

  // 4. Manual Meeting Creation
  console.log('\n--- 4. Direct Meeting Creation (POST /api/meetings) ---');
  let createdMeetingId = '';
  let createdActionItemId = '';
  {
    const newMeetingPayload = {
      title: 'Q1 AI Security and Zero-Trust Strategy',
      summary: 'Executive alignment on implementing mutual TLS and token rotation across all microservices before end of January.',
      keyPoints: [
        'Mutual TLS rollout for inter-service communication',
        'Automated 24-hour token rotation policy'
      ],
      decisions: [
        {
          decision: 'Mandate mTLS across Kubernetes cluster by Jan 20',
          rationale: 'Required for compliance and threat mitigation',
          impact: 'high' as const
        }
      ],
      actionItems: [
        {
          task: 'Generate service mesh SPIFFE/SPIRE certificates',
          assignee: 'Alice Vance',
          deadline: '2026-01-15',
          priority: 'high' as const,
          status: 'pending' as const
        },
        {
          task: 'Conduct penetration test on auth gateway',
          assignee: 'Bob Security',
          deadline: '2026-01-25',
          priority: 'medium' as const,
          status: 'pending' as const
        }
      ],
      attendees: ['Alice Vance (SecOps)', 'Bob Security (Lead)', 'Carol (Infra)'],
      tags: ['Security', 'mTLS', 'Architecture']
    };

    const res = await callApi('/api/meetings', 'POST', newMeetingPayload);
    recordResult('Create meeting', 'POST', '/api/meetings', res.status, 201, newMeetingPayload, res.data);
    if (res.data?.data?.id) {
      createdMeetingId = res.data.data.id;
      createdActionItemId = res.data.data.actionItems[0].id;
    }
  }

  // 5. Meeting Retrieval by ID
  console.log('\n--- 5. Meeting Retrieval (GET /api/meetings/:id) ---');
  {
    const targetId = createdMeetingId || firstMeetingId;
    const res = await callApi(`/api/meetings/${targetId}`, 'GET');
    recordResult('Retrieve meeting by ID', 'GET', `/api/meetings/${targetId}`, res.status, 200, null, res.data);

    // Non-existent ID
    const notFoundRes = await callApi('/api/meetings/non-existent-id-999', 'GET');
    recordResult('Meeting not found 404', 'GET', '/api/meetings/non-existent-id-999', notFoundRes.status, 404, null, notFoundRes.data);
  }

  // 6. Action Item Retrieval for Meeting
  console.log('\n--- 6. Action Items for Meeting (GET /api/meetings/:id/action-items) ---');
  {
    const targetId = createdMeetingId || firstMeetingId;
    const res = await callApi(`/api/meetings/${targetId}/action-items`, 'GET');
    recordResult('Get meeting action items', 'GET', `/api/meetings/${targetId}/action-items`, res.status, 200, null, res.data);
  }

  // 7. Update Action Item Status
  console.log('\n--- 7. Update Action Item Status (PATCH /api/meetings/:id/action-items/:actionId) ---');
  {
    const targetMeetingId = createdMeetingId || firstMeetingId;
    const targetActionId = createdActionItemId || 'act-1';
    const updatePayload = {
      status: 'completed',
      assignee: 'Alice Vance (Promoted)'
    };

    const res = await callApi(
      `/api/meetings/${targetMeetingId}/action-items/${targetActionId}`,
      'PATCH',
      updatePayload
    );
    recordResult(
      'Update meeting action item',
      'PATCH',
      `/api/meetings/${targetMeetingId}/action-items/${targetActionId}`,
      res.status,
      200,
      updatePayload,
      res.data
    );
  }

  // 8. Global Action Items Query
  console.log('\n--- 8. Global Action Items Listing (GET /api/action-items) ---');
  {
    const res = await callApi('/api/action-items?status=completed', 'GET');
    recordResult('List global action items', 'GET', '/api/action-items?status=completed', res.status, 200, null, res.data);
  }

  // 9. Meeting Generation with Real Google Gemini API (POST /api/meetings/generate)
  console.log('\n--- 9. Meeting Generation & Auto-Save via Real Gemini API ---');
  let generatedMeetingId = '';
  {
    const genPayload = {
      transcript: `David: Let's confirm the new Stripe billing webhooks rollout.
Elena: I will write the signature verification middleware by Thursday.
David: Approved. Someone should also audit the old webhook retry queue eventually.`,
      title: 'Billing Webhooks Sync',
      save: true
    };

    const res = await callApi('/api/meetings/generate', 'POST', genPayload);
    const isValidResponse = res.status === 201 || (res.status === 429 && res.data?.error?.code === 'RATE_LIMIT_EXCEEDED');
    recordResult('Generate & save meeting or handle rate limit gracefully', 'POST', '/api/meetings/generate', res.status, isValidResponse ? res.status : 201, genPayload, res.data);
    if (res.data?.data?.id) {
      generatedMeetingId = res.data.data.id;
    }
  }

  // 10. Meeting Export Endpoints (GET /api/meetings/export and GET /api/meetings/:id/export)
  console.log('\n--- 10. Meeting Export Endpoints ---');
  {
    // Bulk CSV Export
    const bulkCsvRes = await callApi('/api/meetings/export?format=csv', 'GET');
    recordResult('Bulk export meetings CSV', 'GET', '/api/meetings/export?format=csv', bulkCsvRes.status, 200, null, typeof bulkCsvRes.data === 'string' ? bulkCsvRes.data.slice(0, 80) : bulkCsvRes.data);

    // Bulk JSON Export
    const bulkJsonRes = await callApi('/api/meetings/export?format=json', 'GET');
    recordResult('Bulk export meetings JSON', 'GET', '/api/meetings/export?format=json', bulkJsonRes.status, 200, null, bulkJsonRes.data);

    // Single Meeting Markdown Export
    const targetExportId = createdMeetingId || generatedMeetingId;
    if (targetExportId) {
      const singleMdRes = await callApi(`/api/meetings/${targetExportId}/export?format=markdown`, 'GET');
      recordResult('Single meeting Markdown export', 'GET', `/api/meetings/${targetExportId}/export?format=markdown`, singleMdRes.status, 200, null, typeof singleMdRes.data === 'string' ? singleMdRes.data.slice(0, 80) : singleMdRes.data);

      const singleCsvRes = await callApi(`/api/meetings/${targetExportId}/export?format=csv`, 'GET');
      recordResult('Single meeting CSV export', 'GET', `/api/meetings/${targetExportId}/export?format=csv`, singleCsvRes.status, 200, null, typeof singleCsvRes.data === 'string' ? singleCsvRes.data.slice(0, 80) : singleCsvRes.data);
    }
  }

  // 11. Meeting Deletion
  console.log('\n--- 11. Meeting Deletion (DELETE /api/meetings/:id) ---');
  {
    const deleteId = createdMeetingId || generatedMeetingId;
    const res = await callApi(`/api/meetings/${deleteId}`, 'DELETE');
    recordResult('Delete meeting', 'DELETE', `/api/meetings/${deleteId}`, res.status, 200, null, res.data);

    // Verify subsequent GET returns 404
    const verifyRes = await callApi(`/api/meetings/${deleteId}`, 'GET');
    recordResult('Verify deleted meeting returns 404', 'GET', `/api/meetings/${deleteId}`, verifyRes.status, 404, null, verifyRes.data);
  }

  // Summary
  const passedCount = results.filter(r => r.passed).length;
  const failedCount = results.filter(r => !r.passed).length;

  console.log('\n=====================================================');
  console.log(` REST API TEST SUMMARY: ${passedCount} PASSED, ${failedCount} FAILED (${results.length} total)`);
  console.log('=====================================================');

  if (failedCount > 0) {
    process.exit(1);
  }
}

runRestApiTests().catch(err => {
  console.error('Fatal REST test runner error:', err);
  process.exit(1);
});

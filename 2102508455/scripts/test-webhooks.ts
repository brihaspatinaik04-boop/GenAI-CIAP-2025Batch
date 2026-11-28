import http from 'http';
import dotenv from 'dotenv';
import { verifyWebhookSignature } from '../server/webhookDelivery';

dotenv.config();

const BASE_URL = process.env.TEST_API_URL || 'http://localhost:3000';
const ADMIN_API_KEY = process.env.API_SECRET_KEY || 'minutecraft_sec_key_2026';
const MOCK_RECEIVER_PORT = 4005;

let mockShouldFail = false;
let mockDelayMs = 0;
let receivedEvents: Array<{
  event: string;
  deliveryId: string;
  signature: string;
  timestamp: string;
  rawBody: string;
  verified: boolean;
  payload: any;
}> = [];

async function runWebhookTestSuite() {
  console.log('=====================================================');
  console.log(' MINUTECRAFT AI - WEBHOOK SYSTEM VERIFICATION SUITE');
  console.log(` Target Server: ${BASE_URL}`);
  console.log(` Mock Destination: http://localhost:${MOCK_RECEIVER_PORT}/webhook`);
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

  // 1. Start Mock Webhook Receiver Server on Port 4005
  let testWebhookSecret = 'whsec_test_secret_abc1234567890';
  const mockServer = http.createServer(async (req, res) => {
    let rawBody = '';
    req.on('data', chunk => { rawBody += chunk; });
    req.on('end', async () => {
      if (mockDelayMs > 0) {
        await new Promise(r => setTimeout(r, mockDelayMs));
      }

      if (mockShouldFail) {
        res.statusCode = 500;
        res.setHeader('Content-Type', 'application/json');
        res.end(JSON.stringify({ error: 'Internal Receiver Error' }));
        return;
      }

      const sigHeader = (req.headers['x-minutecraft-signature'] as string) || '';
      const isVerified = verifyWebhookSignature(testWebhookSecret, sigHeader, rawBody);

      let payload: any = {};
      try {
        payload = JSON.parse(rawBody);
      } catch {}

      receivedEvents.push({
        event: (req.headers['x-minutecraft-event'] as string) || '',
        deliveryId: (req.headers['x-minutecraft-delivery'] as string) || '',
        signature: sigHeader,
        timestamp: (req.headers['x-minutecraft-timestamp'] as string) || '',
        rawBody,
        verified: isVerified,
        payload
      });

      res.statusCode = 200;
      res.setHeader('Content-Type', 'application/json');
      res.end(JSON.stringify({ received: true }));
    });
  });

  await new Promise<void>(resolve => {
    mockServer.listen(MOCK_RECEIVER_PORT, () => resolve());
  });

  try {
    // ----------------------------------------------------
    // TEST 1: Safe URL Validation & SSRF Protection
    // ----------------------------------------------------
    console.log('--- TEST 1: SSRF Protection & URL Validation ---');
    {
      // 1a: Reject non-HTTP protocol
      const ftpRes = await fetch(`${BASE_URL}/api/webhooks`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'X-API-Key': ADMIN_API_KEY
        },
        body: JSON.stringify({
          name: 'Malicious FTP Webhook',
          url: 'ftp://evil.com/leak'
        })
      });
      const ftpData = await ftpRes.json();
      assert(ftpRes.status === 400, 'Rejects non-HTTP protocol (ftp://) with 400 Bad Request');
      assert(ftpData.error?.code === 'INVALID_URL', 'Returns INVALID_URL error code');

      // 1b: Reject cloud metadata IP
      const metadataRes = await fetch(`${BASE_URL}/api/webhooks`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'X-API-Key': ADMIN_API_KEY
        },
        body: JSON.stringify({
          name: 'Cloud Metadata Exploit',
          url: 'http://169.254.169.254/latest/meta-data/'
        })
      });
      const metaData = await metadataRes.json();
      assert(metadataRes.status === 400, 'Rejects AWS/GCP cloud metadata IP (169.254.169.254)');
      assert(metaData.error?.message?.includes('link-local'), 'Reports link-local metadata address forbidden');
    }

    // ----------------------------------------------------
    // TEST 2: Register Valid Webhook URL
    // ----------------------------------------------------
    console.log('\n--- TEST 2: Webhook Registration (POST /api/webhooks) ---');
    let registeredWebhookId = '';
    {
      const regRes = await fetch(`${BASE_URL}/api/webhooks`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'X-API-Key': ADMIN_API_KEY
        },
        body: JSON.stringify({
          name: 'CI/CD Automation Pipeline',
          url: `http://localhost:${MOCK_RECEIVER_PORT}/webhook`,
          secret: testWebhookSecret,
          events: ['meeting.generated', 'action_items.extracted', 'webhook.test'],
          isActive: true
        })
      });

      const regData = await regRes.json();
      assert(regRes.status === 201, 'Registers webhook URL with HTTP 201 Created');
      assert(typeof regData.data?.id === 'string', 'Returns unique webhook ID (wh_...)');
      assert(regData.data?.secret === testWebhookSecret, 'Stores custom signing secret');
      assert(regData.data?.isActive === true, 'Webhook is marked active');

      registeredWebhookId = regData.data.id;
    }

    // ----------------------------------------------------
    // TEST 3: Successful Delivery & HMAC-SHA256 Signature Verification
    // ----------------------------------------------------
    console.log('\n--- TEST 3: Successful Delivery & HMAC-SHA256 Verification ---');
    {
      receivedEvents = [];
      mockShouldFail = false;
      mockDelayMs = 0;

      const testRes = await fetch(`${BASE_URL}/api/webhooks/${registeredWebhookId}/test`, {
        method: 'POST',
        headers: { 'X-API-Key': ADMIN_API_KEY }
      });

      const testData = await testRes.json();
      assert(testRes.status === 200, 'Test ping dispatches successfully with HTTP 200 OK');
      assert(testData.data?.status === 'success', 'Delivery status is "success"');
      assert(testData.data?.statusCode === 200, 'Target responded with HTTP 200');
      assert(testData.data?.attempts === 1, 'Delivered on first attempt (1)');

      // Verify what was actually received by mock server
      assert(receivedEvents.length === 1, 'Mock destination server received the webhook request');
      const recv = receivedEvents[0];
      assert(recv.verified === true, 'CRITICAL: HMAC-SHA256 signature verified successfully on destination');
      assert(recv.signature.includes('t=') && recv.signature.includes('v1='), 'Signature follows Stripe standard format (t=...,v1=...)');
      assert(recv.payload?.id?.startsWith('evt_'), 'Payload contains unique event ID (evt_...)');
      assert(typeof recv.payload?.timestamp === 'string', 'Payload contains ISO timestamp');
    }

    // ----------------------------------------------------
    // TEST 4: Automatic Event Dispatch on Meeting Generation
    // ----------------------------------------------------
    console.log('\n--- TEST 4: Automatic meeting.generated Event Trigger ---');
    {
      receivedEvents = [];
      mockShouldFail = false;

      // Create a meeting to trigger meeting.generated and action_items.extracted webhooks
      const genRes = await fetch(`${BASE_URL}/api/meetings`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'X-API-Key': ADMIN_API_KEY
        },
        body: JSON.stringify({
          title: 'Infrastructure Incident Postmortem',
          summary: 'Executive alignment on pod scaling and Helm configuration updates.',
          keyPoints: ['Scale worker pods by 50%', 'Update Helm values file'],
          decisions: [
            {
              decision: 'Scale worker pods by 50%',
              rationale: 'Prevent latency spikes under load',
              impact: 'high'
            }
          ],
          actionItems: [
            {
              task: 'Update Helm values file in repository',
              assignee: 'Elena',
              deadline: 'Wednesday',
              priority: 'high',
              status: 'pending'
            }
          ],
          attendees: ['Alex', 'Elena'],
          tags: ['Incident', 'Infrastructure']
        })
      });

      assert(genRes.status === 201, 'Meeting generated and stored with HTTP 201 Created');

      // Wait a moment for background async webhook dispatch to complete
      await new Promise(r => setTimeout(r, 1200));

      const meetingEvent = receivedEvents.find(e => e.event === 'meeting.generated');
      assert(!!meetingEvent, 'CRITICAL: "meeting.generated" webhook event automatically dispatched');
      if (meetingEvent) {
        assert(meetingEvent.verified === true, 'meeting.generated HMAC signature verified');
        assert(meetingEvent.payload?.data?.summary !== undefined, 'Event payload contains structured summary');
        assert(meetingEvent.payload?.data?.actionItems?.length > 0, 'Event payload contains extracted action items');
        assert(meetingEvent.payload?.data?.decisions?.length > 0, 'Event payload contains logged decisions');
      }

      const actionsEvent = receivedEvents.find(e => e.event === 'action_items.extracted');
      assert(!!actionsEvent, 'CRITICAL: "action_items.extracted" webhook event automatically dispatched');
    }

    // ----------------------------------------------------
    // TEST 5: Failed Webhook Delivery & Retry Handling (500 Error)
    // ----------------------------------------------------
    console.log('\n--- TEST 5: Failed Delivery & Automatic Retry (500 Server Error) ---');
    {
      mockShouldFail = true; // Destination returns 500
      mockDelayMs = 0;

      const testRes = await fetch(`${BASE_URL}/api/webhooks/${registeredWebhookId}/test`, {
        method: 'POST',
        headers: { 'X-API-Key': ADMIN_API_KEY }
      });

      const testData = await testRes.json();
      assert(testRes.status === 502, 'Dispatcher returns 502 when destination permanently fails');
      assert(testData.data?.status === 'failed', 'Delivery status marked as "failed"');
      assert(testData.data?.attempts === 3, 'Retried maximum attempts (3 total: 1 initial + 2 retries)');
      assert(testData.data?.statusCode === 500, 'Recorded last HTTP status code (500)');
      assert(testData.data?.error?.includes('500'), 'Recorded descriptive failure error message');
    }

    // ----------------------------------------------------
    // TEST 6: Webhook Timeout Handling
    // ----------------------------------------------------
    console.log('\n--- TEST 6: Webhook Timeout Protection ---');
    {
      // Create a webhook with tiny timeout or slow destination
      mockShouldFail = false;
      mockDelayMs = 6000; // Exceeds default 5000ms timeout!

      const testRes = await fetch(`${BASE_URL}/api/webhooks/${registeredWebhookId}/test`, {
        method: 'POST',
        headers: { 'X-API-Key': ADMIN_API_KEY }
      });

      const testData = await testRes.json();
      assert(testRes.status === 502, 'Handles timeout failure without crashing');
      assert(testData.data?.status === 'failed', 'Timeout marked as failed');
      assert(testData.data?.error?.includes('timed out'), 'Logs explicit timeout error message');
    }

    // ----------------------------------------------------
    // TEST 7: Delivery Audit Logs Retrieval (GET /api/webhook-deliveries)
    // ----------------------------------------------------
    console.log('\n--- TEST 7: Delivery Audit Log Inspection ---');
    {
      const logRes = await fetch(`${BASE_URL}/api/webhook-deliveries?limit=10`, {
        headers: { 'X-API-Key': ADMIN_API_KEY }
      });
      const logData = await logRes.json();
      assert(logRes.status === 200, 'Retrieves webhook delivery audit logs with HTTP 200 OK');
      assert(logData.data?.items?.length > 0, 'Found delivery records in audit history');

      const firstLog = logData.data.items[0];
      assert(typeof firstLog.id === 'string' && firstLog.id.startsWith('del_'), 'Records unique delivery ID');
      assert(typeof firstLog.durationMs === 'number', 'Tracks execution duration in ms');
      assert(firstLog.requestHeaders['X-MinuteCraft-Signature'] !== undefined, 'Stores sent signature header');
    }
  } finally {
    mockServer.close();
  }

  console.log('\n=====================================================');
  console.log(` WEBHOOK TEST SUMMARY: ${passed} PASSED, ${failed} FAILED (${passed + failed} total)`);
  console.log('=====================================================');

  if (failed > 0) {
    process.exit(1);
  }
}

runWebhookTestSuite().catch(err => {
  console.error('Fatal webhook test runner error:', err);
  process.exit(1);
});

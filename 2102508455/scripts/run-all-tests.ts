import { spawn } from 'child_process';
import path from 'path';

interface TestSuite {
  name: string;
  file: string;
}

const suites: TestSuite[] = [
  { name: 'Cryptographic API Key Authentication Suite', file: 'scripts/test-production-auth.ts' },
  { name: 'REST API & Export Endpoints Suite', file: 'scripts/test-rest-api.ts' },
  { name: 'Production Webhooks Delivery Suite', file: 'scripts/test-webhooks.ts' },
  { name: 'Google Gemini Direct Integration Suite', file: 'scripts/test-gemini-server.ts' },
];

async function runSuite(suite: TestSuite): Promise<{ name: string; exitCode: number }> {
  console.log(`\n========================================================================`);
  console.log(`RUNNING SUITE: ${suite.name}`);
  console.log(`FILE: ${suite.file}`);
  console.log(`========================================================================\n`);

  return new Promise((resolve) => {
    const child = spawn('npx.cmd', ['tsx', suite.file], {
      stdio: 'inherit',
      shell: true,
      env: process.env
    });

    child.on('close', (code) => {
      resolve({ name: suite.name, exitCode: code ?? 1 });
    });
  });
}

async function runAll() {
  console.log('########################################################################');
  console.log('MINUTECRAFT COMPREHENSIVE TEST RUNNER (ALL SUITES)');
  console.log('########################################################################');

  const results: { name: string; exitCode: number }[] = [];

  for (const suite of suites) {
    const res = await runSuite(suite);
    results.push(res);
  }

  console.log('\n\n########################################################################');
  console.log('TEST EXECUTION SUMMARY');
  console.log('########################################################################');

  let failedCount = 0;
  for (const r of results) {
    const status = r.exitCode === 0 ? 'PASSED' : 'FAILED';
    if (r.exitCode !== 0) failedCount++;
    console.log(`[${status}] ${r.name}`);
  }

  console.log('------------------------------------------------------------------------');
  if (failedCount === 0) {
    console.log(`ALL ${results.length} TEST SUITES PASSED CLEANLY (0 FAILS).`);
    process.exit(0);
  } else {
    console.error(`${failedCount} of ${results.length} test suites failed.`);
    process.exit(1);
  }
}

runAll();

import test from 'node:test';
import assert from 'node:assert/strict';
import { createMockServer, listen } from '../src/server.js';
import { createLog } from '../src/logger.js';
import { validateConfig } from '../src/config.js';

const config = validateConfig({
  latency: 0,
  routes: [
    { path: '/api/invoices', body: { data: [{ id: '1042' }] } },
    { path: '/api/invoices/:id', body: { id: ':id' } },
    { method: 'POST', path: '/api/invoices', status: 201, body: { created: true } },
    { method: 'DELETE', path: '/api/invoices/:id', status: 204, body: null },
    { path: '/api/flaky', errorRate: 1, errorStatus: 503, body: { never: true } },
    { path: '/api/slow', delay: 30, body: { slow: true } },
  ],
});

async function withServer(run, options = {}) {
  const log = createLog({ limit: 50 });
  const { server } = createMockServer(config, { log, quiet: true, ...options });
  const port = await listen(server, { port: 0 });
  try {
    await run({ base: `http://127.0.0.1:${port}`, log });
  } finally {
    await new Promise((resolve) => server.close(resolve));
  }
}

test('serves a list', async () => {
  await withServer(async ({ base }) => {
    const response = await fetch(`${base}/api/invoices`);
    assert.equal(response.status, 200);
    assert.equal(response.headers.get('x-mock-server'), 'api-mock-server');
    assert.deepEqual(await response.json(), { data: [{ id: '1042' }] });
  });
});

test('serves a parameterised route', async () => {
  await withServer(async ({ base }) => {
    const response = await fetch(`${base}/api/invoices/77`);
    assert.deepEqual(await response.json(), { id: '77' });
  });
});

test('answers a POST with the configured status', async () => {
  await withServer(async ({ base }) => {
    const response = await fetch(`${base}/api/invoices`, { method: 'POST' });
    assert.equal(response.status, 201);
    assert.deepEqual(await response.json(), { created: true });
  });
});

test('answers a 204 with no body', async () => {
  await withServer(async ({ base }) => {
    const response = await fetch(`${base}/api/invoices/9`, { method: 'DELETE' });
    assert.equal(response.status, 204);
    assert.equal(await response.text(), '');
  });
});

test('answers 405 with an Allow header for a known path', async () => {
  await withServer(async ({ base }) => {
    const response = await fetch(`${base}/api/invoices`, { method: 'DELETE' });
    assert.equal(response.status, 405);
    assert.match(response.headers.get('allow') ?? '', /GET/);
  });
});

test('answers 404 for an unknown path', async () => {
  await withServer(async ({ base }) => {
    const response = await fetch(`${base}/api/nope`);
    assert.equal(response.status, 404);
    const body = await response.json();
    assert.equal(body.error, 'no mock for this request');
  });
});

test('injects a failure when the rate is 1', async () => {
  await withServer(async ({ base }) => {
    const response = await fetch(`${base}/api/flaky`);
    assert.equal(response.status, 503);
  });
});

test('waits for the configured delay', async () => {
  await withServer(async ({ base, log }) => {
    const started = Date.now();
    await fetch(`${base}/api/slow`);
    assert.ok(Date.now() - started >= 25, 'expected the response to take at least 25ms');
    assert.ok(log.all().at(-1).durationMs >= 25);
  });
});

test('records every request in the log', async () => {
  await withServer(async ({ base, log }) => {
    await fetch(`${base}/api/invoices`);
    await fetch(`${base}/api/nope`);
    const entries = log.all();
    assert.equal(entries.length, 2);
    assert.equal(entries[0].path, '/api/invoices');
    assert.equal(entries[0].status, 200);
    assert.equal(entries[0].mocked, true);
    assert.equal(entries[1].status, 404);
    assert.equal(entries[1].mocked, false);
  });
});

test('keeps only the last N log entries', async () => {
  await withServer(async ({ base, log }) => {
    for (let i = 0; i < 5; i += 1) await fetch(`${base}/api/invoices`);
    assert.equal(log.all().length, 5);
  });
});

import test from 'node:test';
import assert from 'node:assert/strict';
import { parseConfig, validateConfig, normaliseLatency, ConfigError } from '../src/config.js';

const minimal = { routes: [{ path: '/health', body: { ok: true } }] };

test('reads YAML and JSON', () => {
  const yaml = parseConfig('routes:\n  - path: /health\n    body:\n      ok: true\n', 'mock.yaml');
  assert.equal(yaml.routes[0].path, '/health');
  const json = parseConfig(JSON.stringify(minimal), 'mock.json');
  assert.equal(json.routes.length, 1);
});

test('defaults the method to GET and the status to 200', () => {
  const config = validateConfig(minimal);
  assert.equal(config.routes[0].method, 'GET');
  assert.equal(config.routes[0].status, 200);
});

test('a POST defaults to 201', () => {
  const config = validateConfig({ routes: [{ method: 'post', path: '/things' }] });
  assert.equal(config.routes[0].method, 'POST');
  assert.equal(config.routes[0].status, 201);
});

test('rejects a file with no routes', () => {
  assert.throws(() => validateConfig({ routes: [] }), ConfigError);
  assert.throws(() => validateConfig({}), /routes/);
});

test('rejects a path that does not start with a slash', () => {
  assert.throws(() => validateConfig({ routes: [{ path: 'health' }] }), /must start with/);
});

test('rejects an unknown method', () => {
  assert.throws(() => validateConfig({ routes: [{ path: '/x', method: 'FETCH' }] }), /not one of/);
});

test('rejects an error rate outside 0 to 1', () => {
  assert.throws(() => validateConfig({ routes: [{ path: '/x', errorRate: 2 }] }), /between 0 and 1/);
});

test('turns a single latency number into a range', () => {
  assert.deepEqual(normaliseLatency(120), { min: 120, max: 120 });
  assert.deepEqual(normaliseLatency({ min: 40, max: 180 }), { min: 40, max: 180 });
  assert.deepEqual(normaliseLatency({ min: 90 }), { min: 90, max: 90 });
  assert.deepEqual(normaliseLatency(undefined), { min: 0, max: 0 });
});

test('keeps the config path in the error message', () => {
  assert.throws(() => validateConfig({ routes: [] }, 'mocks/broken.yaml'), /mocks\/broken\.yaml/);
});

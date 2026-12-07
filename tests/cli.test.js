import test from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

const cli = join(import.meta.dirname, '..', 'bin', 'api-mock.js');
const run = (args) => spawnSync(process.execPath, [cli, ...args], { encoding: 'utf8' });

test('prints usage', () => {
  const result = run(['help']);
  assert.equal(result.status, 0);
  assert.match(result.stdout, /api-mock serve/);
});

test('validates a good file', () => {
  const result = run(['validate', '--file=mocks/example.yaml']);
  assert.equal(result.status, 0);
  assert.match(result.stdout, /5 routes/);
});

test('fails on a missing file', () => {
  const result = run(['validate', '--file=/nope/missing.yaml']);
  assert.equal(result.status, 2);
});

test('fails on a broken config with a message about the file', () => {
  const dir = mkdtempSync(join(tmpdir(), 'api-mock-'));
  const file = join(dir, 'broken.yaml');
  writeFileSync(file, 'routes:\n  - path: nope\n');
  const result = run(['validate', `--file=${file}`]);
  assert.equal(result.status, 1);
  assert.match(result.stderr, /must start with/);
});

test('rejects an unknown command', () => {
  const result = run(['frobnicate']);
  assert.equal(result.status, 2);
  assert.match(result.stderr, /Unknown command/);
});

import test from 'node:test';
import assert from 'node:assert/strict';
import { compileRoutes, findRoute, allowedMethods } from '../src/router.js';
import { renderBody, latencyFor, shouldFail } from '../src/responder.js';

const routes = compileRoutes([
  { method: 'GET', path: '/api/invoices', status: 200, body: null },
  { method: 'GET', path: '/api/invoices/:id', status: 200, body: null },
  { method: 'POST', path: '/api/invoices', status: 201, body: null },
]);

test('matches a literal path', () => {
  assert.equal(findRoute(routes, 'GET', '/api/invoices').route.path, '/api/invoices');
});

test('matches a path with a parameter', () => {
  const match = findRoute(routes, 'GET', '/api/invoices/1042');
  assert.equal(match.route.path, '/api/invoices/:id');
  assert.deepEqual(match.params, { id: '1042' });
});

test('decodes a parameter', () => {
  assert.deepEqual(findRoute(routes, 'GET', '/api/invoices/a%20b').params, { id: 'a b' });
});

test('returns null when nothing matches', () => {
  assert.equal(findRoute(routes, 'GET', '/api/nope'), null);
  assert.equal(findRoute(routes, 'GET', '/api/invoices/1042/lines'), null);
});

test('lists the methods a path does support', () => {
  assert.deepEqual(allowedMethods(routes, '/api/invoices'), ['GET', 'POST']);
  assert.deepEqual(allowedMethods(routes, '/api/nothing'), []);
});

test('substitutes params inside nested bodies', () => {
  const body = { id: ':id', lines: [{ href: '/api/invoices/:id' }], meta: { method: ':method' } };
  assert.deepEqual(renderBody(body, { id: '7' }, { method: 'GET', pathname: '/api/invoices/7' }), {
    id: '7',
    lines: [{ href: '/api/invoices/7' }],
    meta: { method: 'GET' },
  });
});

test('leaves an unknown placeholder alone', () => {
  assert.equal(renderBody(':nope', {}, { method: 'GET', pathname: '/' }), ':nope');
});

test('picks a latency inside the range', () => {
  assert.equal(latencyFor({ min: 100, max: 200 }, () => 0), 100);
  assert.equal(latencyFor({ min: 100, max: 200 }, () => 1), 200);
  assert.equal(latencyFor({ min: 0, max: 0 }), 0);
});

test('injects a failure only when the dice say so', () => {
  assert.equal(shouldFail({ errorRate: 0.5 }, 0, () => 0.2), true);
  assert.equal(shouldFail({ errorRate: 0.5 }, 0, () => 0.9), false);
  assert.equal(shouldFail({}, 0, () => 0), false);
});

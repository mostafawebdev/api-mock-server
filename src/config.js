import { readFileSync } from 'node:fs';
import { extname } from 'node:path';
import YAML from 'yaml';

/**
 * A mock file is small enough to validate by hand, and doing it here means a
 * typo in the YAML is a clear message at start-up instead of a 500 at the
 * moment a client calls the route.
 */
export class ConfigError extends Error {}

const METHODS = ['GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'HEAD', 'OPTIONS'];

export function parseConfig(text, source = '<string>') {
  const data = extname(source).toLowerCase() === '.json' ? JSON.parse(text) : YAML.parse(text);
  return validateConfig(data, source);
}

export function loadConfig(path) {
  return parseConfig(readFileSync(path, 'utf8'), path);
}

export function validateConfig(data, source = '<config>') {
  const fail = (message) => {
    throw new ConfigError(`${source}: ${message}`);
  };

  if (data === null || typeof data !== 'object' || Array.isArray(data)) {
    fail('the file must be an object with a "routes" list');
  }
  if (!Array.isArray(data.routes) || data.routes.length === 0) {
    fail('"routes" must be a non-empty list');
  }

  const routes = data.routes.map((route, index) => {
    const where = `routes[${index}]`;
    if (typeof route?.path !== 'string' || !route.path.startsWith('/')) {
      fail(`${where}.path must start with "/"`);
    }
    const method = String(route.method ?? 'GET').toUpperCase();
    if (!METHODS.includes(method)) {
      fail(`${where}.method "${route.method}" is not one of ${METHODS.join(', ')}`);
    }
    if (route.status !== undefined && (typeof route.status !== 'number' || route.status < 100 || route.status > 599)) {
      fail(`${where}.status must be an HTTP status number`);
    }
    if (route.errorRate !== undefined && (typeof route.errorRate !== 'number' || route.errorRate < 0 || route.errorRate > 1)) {
      fail(`${where}.errorRate must be between 0 and 1`);
    }
    return {
      method,
      path: route.path,
      status: route.status ?? (method === 'POST' ? 201 : 200),
      body: route.body ?? null,
      headers: route.headers ?? {},
      errorRate: route.errorRate,
      errorStatus: route.errorStatus ?? 503,
      errorBody: route.errorBody ?? { error: 'injected failure', route: route.path },
      delay: route.delay,
    };
  });

  return {
    port: data.port ?? 4010,
    host: data.host ?? '127.0.0.1',
    latency: normaliseLatency(data.latency),
    errorRate: clampRate(data.errorRate ?? 0),
    routes,
  };
}

function clampRate(value) {
  if (typeof value !== 'number' || Number.isNaN(value)) return 0;
  return Math.min(1, Math.max(0, value));
}

/** `latency: 120` means exactly 120ms; an object means a range. */
export function normaliseLatency(latency) {
  if (latency === undefined || latency === null) return { min: 0, max: 0 };
  if (typeof latency === 'number') {
    return { min: Math.max(0, latency), max: Math.max(0, latency) };
  }
  const min = Math.max(0, Number(latency.min ?? 0));
  const max = Math.max(min, Number(latency.max ?? min));
  return { min, max };
}

/**
 * Turning a matched route into a response.
 *
 * Bodies are data, not code: the only substitution is `:param` inside strings,
 * which is enough for ids and names and cannot execute anything.
 */
export function renderBody(body, params, request) {
  if (body === null || body === undefined) return null;
  if (typeof body === 'string') return substitute(body, params, request);
  if (Array.isArray(body)) return body.map((item) => renderBody(item, params, request));
  if (typeof body === 'object') {
    return Object.fromEntries(
      Object.entries(body).map(([key, value]) => [key, renderBody(value, params, request)]),
    );
  }
  return body;
}

function substitute(text, params, request) {
  return text.replace(/:([a-zA-Z_][a-zA-Z0-9_]*)/g, (whole, name) => {
    if (name in params) return params[name];
    if (name === 'method') return request.method;
    if (name === 'path') return request.pathname;
    return whole;
  });
}

export function shouldFail(route, globalRate, random = Math.random) {
  const rate = route.errorRate ?? globalRate;
  return rate > 0 && random() < rate;
}

export function latencyFor(latency, random = Math.random) {
  if (latency.max <= 0) return 0;
  return Math.round(latency.min + random() * (latency.max - latency.min));
}

export const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

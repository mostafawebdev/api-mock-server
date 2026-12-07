import { createServer as createHttpServer } from 'node:http';
import { compileRoutes, findRoute, allowedMethods } from './router.js';
import { latencyFor, renderBody, shouldFail, sleep } from './responder.js';
import { createLog } from './logger.js';

/**
 * The server is a function of the config, so a test can build one on port 0
 * without touching the filesystem or the CLI.
 */
export function createMockServer(config, options = {}) {
  const compiled = compileRoutes(config.routes);
  const log = options.log ?? createLog({ file: options.logFile ?? null });
  const random = options.random ?? Math.random;
  const quiet = options.quiet ?? true;

  const server = createHttpServer(async (req, res) => {
    const started = Date.now();
    const url = new URL(req.url ?? '/', `http://${req.headers.host ?? 'localhost'}`);
    const match = findRoute(compiled, req.method ?? 'GET', url.pathname);

    const finish = (status, body, headers = {}) => {
      const payload = body === null ? '' : JSON.stringify(body);
      res.writeHead(status, {
        'Content-Type': 'application/json; charset=utf-8',
        'X-Mock-Server': 'api-mock-server',
        ...headers,
      });
      res.end(payload);
      const entry = {
        at: new Date().toISOString(),
        method: req.method ?? 'GET',
        path: url.pathname + url.search,
        status,
        durationMs: Date.now() - started,
        mocked: Boolean(match),
      };
      log.add(entry);
      if (!quiet) console.log(`${entry.status} ${entry.method} ${entry.path} ${entry.durationMs}ms`);
    };

    if (!match) {
      const allowed = allowedMethods(compiled, url.pathname);
      if (allowed.length > 0) {
        finish(405, { error: 'method not allowed', allowed }, { Allow: allowed.join(', ') });
        return;
      }
      finish(404, { error: 'no mock for this request', method: req.method, path: url.pathname });
      return;
    }

    const { route, params } = match;
    const delay = route.delay ?? latencyFor(config.latency, random);
    if (delay > 0) await sleep(delay);

    if (shouldFail(route, config.errorRate, random)) {
      finish(route.errorStatus, renderBody(route.errorBody, params, { method: req.method, pathname: url.pathname }));
      return;
    }

    finish(
      route.status,
      renderBody(route.body, params, { method: req.method, pathname: url.pathname }),
      route.headers,
    );
  });

  return { server, log, routes: compiled };
}

export function listen(server, { port = 0, host = '127.0.0.1' } = {}) {
  return new Promise((resolve, reject) => {
    server.once('error', reject);
    server.listen(port, host, () => {
      const address = server.address();
      resolve(typeof address === 'object' && address ? address.port : port);
    });
  });
}

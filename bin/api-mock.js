#!/usr/bin/env node
import { existsSync } from 'node:fs';
import { loadConfig, ConfigError, normaliseLatency } from '../src/config.js';
import { createMockServer, listen } from '../src/server.js';
import { createLog, formatEntry } from '../src/logger.js';

const USAGE = `api-mock — serve a mock REST API from one JSON or YAML file

Usage:
  api-mock serve --file=mocks/example.yaml [options]
  api-mock validate --file=mocks/example.yaml
  api-mock help

Options for serve:
  --file=PATH       Mock file to load (required)
  --port=N          Port to listen on (default: from the file, else 4010)
  --host=ADDRESS    Address to bind (default: 127.0.0.1)
  --latency=RANGE   Override latency, e.g. --latency=50-300 or --latency=80
  --fail=RATE       Override the error rate, 0 to 1
  --log=PATH        Append one JSON line per request to PATH
  --quiet           Do not print each request

Examples:
  api-mock serve --file=mocks/example.yaml
  api-mock serve --file=mocks/example.yaml --latency=200-600 --fail=0.1 --log=requests.jsonl
  curl -s localhost:4010/api/invoices | jq '.data[0]'
`;

function parseArgs(argv) {
  const options = {};
  for (const arg of argv) {
    if (!arg.startsWith('--')) continue;
    const [key, value] = arg.slice(2).split('=');
    options[key] = value ?? true;
  }
  return options;
}

function parseRange(value) {
  if (value === undefined) return undefined;
  if (typeof value === 'string' && value.includes('-')) {
    const [min, max] = value.split('-').map(Number);
    return normaliseLatency({ min, max });
  }
  return normaliseLatency(Number(value));
}

async function main() {
  const [command = 'help', ...rest] = process.argv.slice(2);
  const options = parseArgs(rest);

  if (command === 'help' || options.help) {
    process.stdout.write(USAGE);
    return 0;
  }

  if (command !== 'serve' && command !== 'validate') {
    process.stderr.write(`Unknown command: ${command}\n`);
    return 2;
  }

  const file = options.file;
  if (!file) {
    process.stderr.write('Missing --file. Run api-mock help.\n');
    return 2;
  }
  if (!existsSync(file)) {
    process.stderr.write(`Cannot read ${file}\n`);
    return 2;
  }

  let config;
  try {
    config = loadConfig(file);
  } catch (error) {
    if (error instanceof ConfigError) {
      process.stderr.write(`Config error: ${error.message}\n`);
      return 1;
    }
    throw error;
  }

  if (command === 'validate') {
    process.stdout.write(`${file}: ${config.routes.length} routes, latency ${config.latency.min}-${config.latency.max}ms, error rate ${config.errorRate}\n`);
    return 0;
  }

  if (options.latency !== undefined) config.latency = parseRange(options.latency);
  if (options.fail !== undefined) config.errorRate = Math.min(1, Math.max(0, Number(options.fail)));

  const log = createLog({ file: typeof options.log === 'string' ? options.log : null });
  const { server } = createMockServer(config, { log, quiet: options.quiet === true });

  const port = await listen(server, {
    port: Number(options.port ?? config.port),
    host: typeof options.host === 'string' ? options.host : config.host,
  });

  process.stdout.write(`api-mock listening on http://${config.host}:${port} (${config.routes.length} routes)\n`);
  for (const route of config.routes) {
    process.stdout.write(`  ${route.method.padEnd(6)} ${route.path}  →  ${route.status}\n`);
  }

  const shutdown = () => {
    server.close(() => process.exit(0));
  };
  process.on('SIGINT', shutdown);
  process.on('SIGTERM', shutdown);
  return new Promise(() => {});
}

main().then((code) => {
  if (typeof code === 'number') process.exit(code);
});

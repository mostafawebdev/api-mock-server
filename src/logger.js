import { appendFileSync } from 'node:fs';

/**
 * The request log: a bounded ring buffer for the terminal and an optional
 * JSONL file for tests or a dashboard.
 */
export function createLog({ limit = 100, file = null } = {}) {
  const entries = [];

  return {
    add(entry) {
      entries.push(entry);
      if (entries.length > limit) entries.shift();
      if (file) appendFileSync(file, JSON.stringify(entry) + '\n');
    },
    all() {
      return [...entries];
    },
    clear() {
      entries.length = 0;
    },
  };
}

export function formatEntry(entry) {
  const status = String(entry.status).padEnd(3);
  return `${entry.at}  ${status}  ${String(entry.durationMs).padStart(4)}ms  ${entry.method} ${entry.path}${entry.mocked ? '' : '  (no route)'}`;
}

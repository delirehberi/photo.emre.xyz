import { DatabaseSync } from 'node:sqlite';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import type { ReplayDatabase } from '../../src/lib/security/replay-store';

const MIGRATION_PATH = path.resolve(
  __dirname,
  '../../migrations/0001_used_events.sql',
);

/**
 * A ReplayDatabase backed by real SQLite, built from the production migration,
 * so tests run the same SQL that D1 runs.
 */
export function createSqliteReplayDatabase(): ReplayDatabase & {
  rowCount(): number;
} {
  const sqlite = new DatabaseSync(':memory:');
  sqlite.exec(readFileSync(MIGRATION_PATH, 'utf8'));
  return {
    prepare(sql: string) {
      const statement = sqlite.prepare(sql);
      return {
        bind(...values: unknown[]) {
          return {
            run: async () => {
              const result = statement.run(...(values as (string | number)[]));
              return { meta: { changes: Number(result.changes) } };
            },
          };
        },
      };
    },
    rowCount() {
      const row = sqlite
        .prepare('SELECT COUNT(*) AS total FROM used_events')
        .get() as { total: number };
      return row.total;
    },
  };
}

/** A ReplayDatabase whose every query fails, as when D1 is unreachable. */
export function createFailingReplayDatabase(): ReplayDatabase {
  return {
    prepare() {
      throw new Error('D1 unreachable');
    },
  };
}

export function localsWithReplayDatabase(database: ReplayDatabase): unknown {
  return { runtime: { env: { REPLAY_DB: database } } };
}

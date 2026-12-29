/**
 * Replay protection for signed admin and cache-purge events.
 *
 * Used event IDs live in a Cloudflare D1 table (`migrations/0001_used_events.sql`).
 * D1 has a single primary, so one `INSERT ... ON CONFLICT` statement is atomic
 * across server instances: of two simultaneous requests with the same event ID,
 * exactly one changes a row and the other does not.
 */

import type { Runtime } from '@astrojs/cloudflare';

/** Name of the D1 binding in `wrangler.jsonc`. */
export const REPLAY_DB_BINDING = 'REPLAY_DB';

/** Event IDs are kept this long after the last moment the event is still accepted. */
const RETENTION_MARGIN_SECONDS = 1;

/** The part of the D1 API the store uses. */
export interface ReplayDatabase {
  prepare(sql: string): {
    bind(...values: unknown[]): {
      run(): Promise<{ meta: { changes: number } }>;
    };
  };
}

export type ClaimResult = 'claimed' | 'replayed';

/** Thrown when the store cannot be reached or is not configured. Callers fail closed. */
export class ReplayStoreUnavailableError extends Error {
  constructor(message: string, options?: { cause?: unknown }) {
    super(message, options);
    this.name = 'ReplayStoreUnavailableError';
  }
}

const DELETE_EXPIRED_SQL = 'DELETE FROM used_events WHERE expires_at <= ?1';

// An expired row is taken over, so a stale row never blocks a new event ID.
const CLAIM_SQL = `INSERT INTO used_events (event_id, expires_at) VALUES (?1, ?2)
ON CONFLICT (event_id) DO UPDATE SET expires_at = excluded.expires_at
WHERE used_events.expires_at <= ?3`;

/**
 * Reads the replay database from the request's Cloudflare runtime.
 * Throws `ReplayStoreUnavailableError` when the binding is missing.
 */
export function getReplayDatabase(locals: unknown): ReplayDatabase {
  const runtime = (
    locals as Partial<Runtime<{ [REPLAY_DB_BINDING]?: ReplayDatabase }>>
  ).runtime;
  const database = runtime?.env?.[REPLAY_DB_BINDING];
  if (!database) {
    throw new ReplayStoreUnavailableError(
      `Replay store binding ${REPLAY_DB_BINDING} is not configured`,
    );
  }
  return database;
}

/**
 * Records an event ID as used. Returns `replayed` when the ID is already stored
 * and has not expired.
 *
 * @param lastAcceptedAt Unix seconds of the last moment the event could still pass
 *   its time-window check (`created_at` plus the window).
 * @param now Current Unix seconds.
 */
export async function claimEventId(
  database: ReplayDatabase,
  eventId: string,
  lastAcceptedAt: number,
  now: number,
): Promise<ClaimResult> {
  try {
    await database.prepare(DELETE_EXPIRED_SQL).bind(now).run();
    const result = await database
      .prepare(CLAIM_SQL)
      .bind(eventId, lastAcceptedAt + RETENTION_MARGIN_SECONDS, now)
      .run();
    return result.meta.changes > 0 ? 'claimed' : 'replayed';
  } catch (error) {
    throw new ReplayStoreUnavailableError('Replay store query failed', {
      cause: error,
    });
  }
}

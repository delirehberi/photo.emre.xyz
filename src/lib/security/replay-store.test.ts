import { describe, it, expect } from 'vitest';
import {
  claimEventId,
  getReplayDatabase,
  ReplayStoreUnavailableError,
} from './replay-store';
import {
  createFailingReplayDatabase,
  createSqliteReplayDatabase,
  localsWithReplayDatabase,
} from '../../../tests/support/replay-database';

const NOW = 1_800_000_000;
const WINDOW_SECONDS = 120;
const EVENT_ID = 'a'.repeat(64);

describe('claimEventId', () => {
  it('claims an event once and reports every later use as replayed', async () => {
    const database = createSqliteReplayDatabase();
    const lastAcceptedAt = NOW + WINDOW_SECONDS;

    expect(await claimEventId(database, EVENT_ID, lastAcceptedAt, NOW)).toBe(
      'claimed',
    );
    expect(
      await claimEventId(database, EVENT_ID, lastAcceptedAt, NOW + 5),
    ).toBe('replayed');
  });

  it('lets exactly one of many simultaneous requests claim the same event', async () => {
    const database = createSqliteReplayDatabase();
    const results = await Promise.all(
      Array.from({ length: 10 }, () =>
        claimEventId(database, EVENT_ID, NOW + WINDOW_SECONDS, NOW),
      ),
    );

    expect(results.filter((result) => result === 'claimed')).toHaveLength(1);
    expect(results.filter((result) => result === 'replayed')).toHaveLength(9);
  });

  it('keeps different events independent', async () => {
    const database = createSqliteReplayDatabase();
    const lastAcceptedAt = NOW + WINDOW_SECONDS;

    expect(
      await claimEventId(database, 'b'.repeat(64), lastAcceptedAt, NOW),
    ).toBe('claimed');
    expect(
      await claimEventId(database, 'c'.repeat(64), lastAcceptedAt, NOW),
    ).toBe('claimed');
  });

  it('still rejects the event on the last second it could be accepted', async () => {
    const database = createSqliteReplayDatabase();
    const lastAcceptedAt = NOW + WINDOW_SECONDS;
    await claimEventId(database, EVENT_ID, lastAcceptedAt, NOW);

    expect(
      await claimEventId(database, EVENT_ID, lastAcceptedAt, lastAcceptedAt),
    ).toBe('replayed');
  });

  it('removes expired event IDs once the event can no longer be accepted', async () => {
    const database = createSqliteReplayDatabase();
    const lastAcceptedAt = NOW + WINDOW_SECONDS;
    await claimEventId(database, EVENT_ID, lastAcceptedAt, NOW);
    expect(database.rowCount()).toBe(1);

    await claimEventId(
      database,
      'd'.repeat(64),
      lastAcceptedAt + 600,
      lastAcceptedAt + 600,
    );

    expect(database.rowCount()).toBe(1);
  });

  it('throws ReplayStoreUnavailableError when the database fails', async () => {
    await expect(
      claimEventId(
        createFailingReplayDatabase(),
        EVENT_ID,
        NOW + WINDOW_SECONDS,
        NOW,
      ),
    ).rejects.toBeInstanceOf(ReplayStoreUnavailableError);
  });
});

describe('getReplayDatabase', () => {
  it('returns the REPLAY_DB binding from the runtime', () => {
    const database = createSqliteReplayDatabase();
    expect(getReplayDatabase(localsWithReplayDatabase(database))).toBe(
      database,
    );
  });

  it('throws ReplayStoreUnavailableError when the binding is missing', () => {
    expect(() => getReplayDatabase({})).toThrow(ReplayStoreUnavailableError);
    expect(() => getReplayDatabase({ runtime: { env: {} } })).toThrow(
      ReplayStoreUnavailableError,
    );
  });
});

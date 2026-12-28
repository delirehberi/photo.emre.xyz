import { describe, it, expect, vi } from 'vitest';
import { getSharedRelayPool } from '../../src/lib/nostr/pool';
import type { NostrEvent } from '../../src/lib/nostr/types';

const worker = vi.hoisted(() => ({
  request: 1,
  contacted: [] as string[][],
}));

/**
 * Stands in for the Workers rule: a pool's sockets belong to the request that
 * first used them, and stay silent for any later request.
 */
vi.mock('nostr-tools/pool', () => ({
  useWebSocketImplementation: () => {},
  SimplePool: class {
    private owner: number | undefined;

    subscribe(
      relays: string[],
      _filter: unknown,
      params: { onevent: (event: { id: string }) => void },
    ) {
      worker.contacted.push(relays);
      this.owner ??= worker.request;
      if (this.owner === worker.request) {
        queueMicrotask(() => params.onevent({ id: 'found' }));
      }
      return { close: () => {} };
    }

    subscribeEose(
      relays: string[],
      _filter: unknown,
      params: { onclose: () => void },
    ) {
      worker.contacted.push(relays);
      queueMicrotask(params.onclose);
      return { close: () => {} };
    }
  },
}));

const query = (): Promise<NostrEvent | null> =>
  getSharedRelayPool().queryOne(
    ['wss://relay.example'],
    { ids: ['found'] },
    { timeoutMs: 20, verifySignatures: false },
  );

describe('server-side relay queries', () => {
  it('still answers after the first request has finished', async () => {
    expect(await query()).toEqual({ id: 'found' });

    worker.request += 1;

    expect(await query()).toEqual({ id: 'found' });
  });

  it('reads straight from the upstream relays', async () => {
    worker.contacted.length = 0;
    const relays = ['wss://relay1.example', 'wss://relay2.example'];

    await getSharedRelayPool().queryOne(
      relays,
      { ids: ['found'] },
      { verifySignatures: false },
    );
    await getSharedRelayPool().queryEvents(relays, { kinds: [1] });

    expect(worker.contacted).toEqual([relays, relays]);
  });
});

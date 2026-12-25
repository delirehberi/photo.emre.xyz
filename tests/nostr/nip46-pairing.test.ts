import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  finalizeEvent,
  generateSecretKey,
  getPublicKey,
} from 'nostr-tools/pure';
import { encrypt, getConversationKey } from 'nostr-tools/nip44';
import {
  Nip46PairingError,
  Nip46Signer,
  NIP46_CONNECT_KIND,
  type Nip46PairingSession,
  type Nip46SubscribePool,
} from '../../src/lib/nostr/signer/nip46';
import type { NostrEvent } from '../../src/lib/nostr/types';

interface MockPool extends Nip46SubscribePool {
  closeSubscription: ReturnType<typeof vi.fn>;
  emit: (event: NostrEvent) => void;
  lastFilter: { kinds: number[]; '#p': string[] } | null;
  lastRelays: string[] | null;
}

function createMockPool(): MockPool {
  let onevent: ((event: NostrEvent) => void) | undefined;
  const closeSubscription = vi.fn();

  const pool: MockPool = {
    closeSubscription,
    lastFilter: null,
    lastRelays: null,
    subscribe(relays, filter, params) {
      pool.lastRelays = relays;
      pool.lastFilter = filter;
      onevent = params.onevent;
      return { close: closeSubscription };
    },
    emit(event) {
      onevent?.(event);
    },
  };

  return pool;
}

function pairingResponseEvent(
  session: Nip46PairingSession,
  bunkerSecretKey: Uint8Array,
  result: string,
): NostrEvent {
  const conversationKey = getConversationKey(
    bunkerSecretKey,
    session.clientPubkey,
  );
  return finalizeEvent(
    {
      kind: NIP46_CONNECT_KIND,
      created_at: Math.floor(Date.now() / 1000),
      tags: [['p', session.clientPubkey]],
      content: encrypt(
        JSON.stringify({ id: 'pair-1', result }),
        conversationKey,
      ),
    },
    bunkerSecretKey,
  );
}

describe('NIP-46 QR pairing wait', () => {
  afterEach(() => {
    vi.useRealTimers();
  });

  it('subscribes to URI relays for kind 24133 addressed to the client pubkey', async () => {
    const session = Nip46Signer.createPairingSession(['wss://relay.emre.xyz']);
    const pool = createMockPool();
    const wait = Nip46Signer.waitForPairingResponse(session, {
      pool,
      timeoutMs: 5_000,
    });

    expect(pool.lastRelays).toEqual(['wss://relay.emre.xyz']);
    expect(pool.lastFilter).toEqual({
      kinds: [NIP46_CONNECT_KIND],
      '#p': [session.clientPubkey],
    });

    const bunkerSecretKey = generateSecretKey();
    pool.emit(pairingResponseEvent(session, bunkerSecretKey, session.secret));

    await expect(wait).resolves.toEqual({
      bunkerPubkey: getPublicKey(bunkerSecretKey),
      pool,
    });
    expect(pool.closeSubscription).toHaveBeenCalled();
  });

  it('rejects a bunker response whose secret does not match', async () => {
    const session = Nip46Signer.createPairingSession(['wss://relay.emre.xyz']);
    const pool = createMockPool();
    const wait = Nip46Signer.waitForPairingResponse(session, {
      pool,
      timeoutMs: 5_000,
    });

    pool.emit(
      pairingResponseEvent(session, generateSecretKey(), 'not-the-secret'),
    );

    await expect(wait).rejects.toMatchObject({
      name: 'Nip46PairingError',
      code: 'wrong_secret',
    });
    expect(pool.closeSubscription).toHaveBeenCalled();
  });

  it('times out and closes the subscription when the bunker never answers', async () => {
    vi.useFakeTimers();
    const session = Nip46Signer.createPairingSession(['wss://relay.emre.xyz']);
    const pool = createMockPool();
    const wait = Nip46Signer.waitForPairingResponse(session, {
      pool,
      timeoutMs: 1_000,
    });
    const expectation = expect(wait).rejects.toBeInstanceOf(Nip46PairingError);

    await vi.advanceTimersByTimeAsync(1_000);
    await expectation;
    await expect(wait).rejects.toMatchObject({ code: 'timeout' });
    expect(pool.closeSubscription).toHaveBeenCalled();
  });

  it('cancels pairing and closes the subscription', async () => {
    const session = Nip46Signer.createPairingSession(['wss://relay.emre.xyz']);
    const pool = createMockPool();
    const abort = new AbortController();
    const wait = Nip46Signer.waitForPairingResponse(session, {
      pool,
      timeoutMs: 5_000,
      signal: abort.signal,
    });

    abort.abort();

    await expect(wait).rejects.toMatchObject({
      name: 'Nip46PairingError',
      code: 'cancelled',
    });
    expect(pool.closeSubscription).toHaveBeenCalled();
  });
});

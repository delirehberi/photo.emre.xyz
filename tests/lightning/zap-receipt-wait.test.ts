import { describe, it, expect, vi, beforeEach } from 'vitest';
import { matchFilter, type Filter } from 'nostr-tools';
import { waitForZapReceipt } from '../../src/lib/lightning/settlement';
import type { NostrEvent } from '../../src/lib/nostr/types';
import {
  BOLT11,
  BOLT11_SATS,
  createReceipt,
  createZapRequest,
  payer,
  provider,
} from './helpers/zap';

const relayEvents: NostrEvent[] = [];

// Behaves like a relay: only events matching the subscription filter arrive.
vi.mock('../../src/lib/nostr/pool', () => ({
  getSharedRelayPool: () => ({
    getPool: () => ({
      subscribeMany: (
        _relays: string[],
        filter: Filter,
        { onevent }: { onevent: (event: NostrEvent) => void },
      ) => {
        queueMicrotask(() =>
          relayEvents
            .filter((event) => matchFilter(filter, event))
            .forEach(onevent),
        );
        return { close: () => {} };
      },
    }),
  }),
}));

describe('waitForZapReceipt', () => {
  const zapRequest = createZapRequest();
  const wait = () =>
    waitForZapReceipt({
      zapRequest,
      receiptPubkey: provider.pubkey,
      bolt11: BOLT11,
      expectedAmountSats: BOLT11_SATS,
      payerPubkey: payer.pubkey,
      timeoutMs: 50,
    });

  beforeEach(() => {
    relayEvents.length = 0;
  });

  it('confirms a spec-shaped receipt', async () => {
    const receipt = createReceipt(zapRequest);
    relayEvents.push(receipt);

    await expect(wait()).resolves.toMatchObject({
      zapReceiptId: receipt.id,
      amountSats: BOLT11_SATS,
      payerPubkey: payer.pubkey,
    });
  });

  it.each([
    [
      'signed by the wrong key',
      createReceipt(zapRequest, { secretKey: payer.secretKey }),
    ],
    [
      'with another invoice',
      createReceipt(zapRequest, { bolt11: 'lnbc100n1p3other' }),
    ],
    ['for another zap request', createReceipt(createZapRequest('Other'))],
  ])('ignores a receipt %s', async (_case, receipt) => {
    relayEvents.push(receipt);

    await expect(wait()).rejects.toThrow(/timed out/);
  });
});

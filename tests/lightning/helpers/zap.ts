import { finalizeEvent } from 'nostr-tools/pure';
import { generateNostrKeypair } from '../../../src/lib/nostr/keys';
import type { NostrEvent } from '../../../src/lib/nostr/types';

export const provider = generateNostrKeypair();
export const payer = generateNostrKeypair();
export const recipient = generateNostrKeypair();

export const BOLT11 = 'lnbc100n1p3expectedinvoice';
export const BOLT11_SATS = 10;
export const PHOTO_EVENT_ID = 'a'.repeat(64);

export function createZapRequest(content = 'Zap'): NostrEvent {
  return finalizeEvent(
    {
      kind: 9734,
      created_at: 1700000000,
      tags: [
        ['p', recipient.pubkey],
        ['amount', String(BOLT11_SATS * 1000)],
        ['e', PHOTO_EVENT_ID],
      ],
      content,
    },
    payer.secretKey,
  );
}

/** Receipt shaped as NIP-57 Appendix E: `e` is the zapped event, not the request. */
export function createReceipt(
  zapRequest: NostrEvent,
  { bolt11 = BOLT11, secretKey = provider.secretKey } = {},
): NostrEvent {
  return finalizeEvent(
    {
      kind: 9735,
      created_at: 1700000001,
      tags: [
        ['p', recipient.pubkey],
        ['P', payer.pubkey],
        ['e', PHOTO_EVENT_ID],
        ['bolt11', bolt11],
        ['description', JSON.stringify(zapRequest)],
      ],
      content: '',
    },
    secretKey,
  );
}

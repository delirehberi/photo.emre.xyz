import { describe, it, expect, vi, afterEach } from 'vitest';
import { finalizeEvent } from 'nostr-tools/pure';
import { createZapInvoice } from '../../src/lib/lightning/lnurl';
import type { EventTemplate } from '../../src/lib/nostr/types';
import {
  invoiceFor,
  PHOTO_EVENT_ID,
  payer,
  provider,
  recipient,
} from './helpers/zap';

const signer = {
  type: 'privateKey' as const,
  signEvent: async (template: EventTemplate) =>
    finalizeEvent(template, payer.secretKey),
};

const params = {
  signer,
  amountSats: 100,
  action: 'photo_tip',
  recipientLud16: 'ana@wallet.example',
  recipientPubkey: recipient.pubkey,
};

function stubProvider(metadata: Record<string, unknown>) {
  const fetchMock = vi.fn(async (url: string) =>
    Response.json(
      new URL(url).pathname.startsWith('/.well-known')
        ? {
            callback: 'https://wallet.example/callback',
            minSendable: 1000,
            maxSendable: 1_000_000_000,
            ...metadata,
          }
        : { pr: invoiceFor(params.amountSats) },
    ),
  );
  vi.stubGlobal('fetch', fetchMock);
  return fetchMock;
}

describe('createZapInvoice', () => {
  afterEach(() => vi.unstubAllGlobals());

  it.each(['recipientLud16', 'recipientPubkey'] as const)(
    'fails without %s and requests no invoice',
    async (field) => {
      const fetchMock = stubProvider({});

      await expect(
        createZapInvoice({ ...params, [field]: '' }),
      ).rejects.toThrow(/recipient .* is required/);
      expect(fetchMock).not.toHaveBeenCalled();
    },
  );

  it('links the zap request to the photo and names the receipt author', async () => {
    stubProvider({ allowsNostr: true, nostrPubkey: provider.pubkey });
    const albumCoordinate = `31922:${recipient.pubkey}:party`;
    const photoSha256 = 'b'.repeat(64);

    const { zap } = await createZapInvoice({
      ...params,
      photoEventId: PHOTO_EVENT_ID,
      albumCoordinate,
      photoSha256,
    });

    expect(zap?.receiptPubkey).toBe(provider.pubkey);
    expect(zap?.zapRequest.tags).toEqual(
      expect.arrayContaining([
        ['p', recipient.pubkey],
        ['e', PHOTO_EVENT_ID],
        ['a', albumCoordinate],
        ['x', photoSha256],
      ]),
    );
  });

  it('sends no zap request when the provider does not allow Nostr', async () => {
    const fetchMock = stubProvider({ nostrPubkey: provider.pubkey });

    const result = await createZapInvoice(params);

    expect(result).toMatchObject({
      bolt11: invoiceFor(params.amountSats),
      zap: null,
    });
    expect(fetchMock.mock.calls[1][0]).not.toContain('nostr=');
  });
});

import { describe, it, expect, vi, afterEach } from 'vitest';
import { verifyEvent } from 'nostr-tools/pure';
import { createTipInvoice } from '../../src/lib/lightning/tip-invoice';
import { requestInvoice } from '../../src/lib/lightning/invoice';
import { waitForVerifiedPayment } from '../../src/lib/lightning/verify';
import { METADATA, ana, emre } from './helpers/tip';
import { PHOTO_EVENT_ID, invoiceFor, provider } from './helpers/zap';

const context = {
  photo: { photoEventId: PHOTO_EVENT_ID },
  memo: 'Tip',
  signer: null,
};

function stubProvider(pr: string, verify?: string) {
  const fetchMock = vi.fn(async (url: string) =>
    Response.json(
      url.includes('/.well-known')
        ? { ...METADATA, allowsNostr: true, nostrPubkey: provider.pubkey }
        : { pr, verify },
    ),
  );
  vi.stubGlobal('fetch', fetchMock);
  return fetchMock;
}

afterEach(() => vi.unstubAllGlobals());

describe('createTipInvoice', () => {
  it('signs each zap without login with its own temporary key', async () => {
    stubProvider(invoiceFor(20));

    const first = await createTipInvoice(emre, 20, context);
    const second = await createTipInvoice(emre, 20, context);
    const request = first.zap!.zapRequest;

    expect(verifyEvent(request)).toBe(true);
    expect(request.pubkey).not.toBe(second.zap!.zapRequest.pubkey);
    expect(request.tags).toEqual(
      expect.arrayContaining([
        ['p', emre.pubkey],
        ['e', PHOTO_EVENT_ID],
      ]),
    );
  });

  it('sends a bare Lightning address a plain payment, no zap', async () => {
    const fetchMock = stubProvider(invoiceFor(80));

    const invoice = await createTipInvoice(ana, 80, context);

    expect(invoice).toEqual({
      bolt11: invoiceFor(80),
      verifyUrl: null,
      zap: null,
    });
    expect(String(fetchMock.mock.calls[1][0])).not.toContain('nostr=');
  });

  it('refuses a recipient without a Lightning address', async () => {
    const fetchMock = stubProvider(invoiceFor(20));

    await expect(
      createTipInvoice({ ...emre, lightningAddress: null }, 20, context),
    ).rejects.toThrow(/Lightning Address is required/);
    expect(fetchMock).not.toHaveBeenCalled();
  });
});

describe('requestInvoice', () => {
  it('rejects an invoice for another amount', async () => {
    stubProvider(invoiceFor(8000));

    await expect(requestInvoice(METADATA, 80)).rejects.toThrow(
      /not for 80 sats/,
    );
  });

  it('accepts only https callback and verify URLs', async () => {
    const fetchMock = stubProvider(
      invoiceFor(80),
      'http://wallet.example/verify/1',
    );

    await expect(
      requestInvoice(
        { ...METADATA, callback: 'http://wallet.example/callback' },
        80,
      ),
    ).rejects.toThrow(/https/);
    expect(fetchMock).not.toHaveBeenCalled();

    const invoice = await requestInvoice(METADATA, 80);
    expect(invoice.verifyUrl).toBeNull();
  });
});

describe('waitForVerifiedPayment', () => {
  const bolt11 = invoiceFor(80);
  const wait = () =>
    waitForVerifiedPayment({
      verifyUrl: 'https://wallet.example/verify/1',
      bolt11,
      signal: new AbortController().signal,
      intervalMs: 1,
      timeoutMs: 50,
    });

  it('keeps asking until the invoice is settled', async () => {
    const fetchMock = vi
      .fn()
      .mockRejectedValueOnce(new Error('offline'))
      .mockResolvedValueOnce(Response.json({ status: 'OK', settled: false }))
      .mockResolvedValue(
        Response.json({ status: 'OK', settled: true, pr: bolt11 }),
      );
    vi.stubGlobal('fetch', fetchMock);
    vi.spyOn(console, 'warn').mockImplementation(() => undefined);

    await expect(wait()).resolves.toBeUndefined();
    expect(fetchMock).toHaveBeenCalledTimes(3);
  });

  it('does not count another settled invoice', async () => {
    vi.stubGlobal('fetch', async () =>
      Response.json({ status: 'OK', settled: true, pr: invoiceFor(1) }),
    );

    await expect(wait()).rejects.toThrow(/not confirmed/);
  });
});

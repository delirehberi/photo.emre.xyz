import { describe, it, expect, vi } from 'vitest';
import {
  TipRun,
  currentPaymentIndex,
  type TipPayment,
} from '../../src/lib/lightning/tip-run';
import { ana, emre, fakeIo } from './helpers/tip';

const payments: TipPayment[] = [
  { recipient: ana, sats: 80, status: 'waiting' },
  { recipient: emre, sats: 20, status: 'waiting' },
];

const statuses = (run: TipRun) => run.getPayments().map((p) => p.status);

describe('TipRun', () => {
  it('pays everyone one after another', async () => {
    const run = new TipRun(payments, fakeIo());
    const paid: string[] = [];

    await run.payAll(async (bolt11) => paid.push(bolt11));

    expect(statuses(run)).toEqual(['paid', 'paid']);
    expect(paid).toEqual(run.getPayments().map((p) => p.invoice?.bolt11));
  });

  it('retries a failed payment without paying the others again', async () => {
    const io = fakeIo();
    const run = new TipRun(payments, io);
    const pay = vi
      .fn<(bolt11: string) => Promise<void>>()
      .mockRejectedValueOnce(new Error('No route'))
      .mockResolvedValue(undefined);

    await run.payAll(pay);
    expect(statuses(run)).toEqual(['failed', 'paid']);

    await run.payAll(pay);

    expect(statuses(run)).toEqual(['paid', 'paid']);
    expect(pay).toHaveBeenCalledTimes(3);
    // The same invoice is paid again, so it cannot go through twice
    expect(pay.mock.calls[2]).toEqual(pay.mock.calls[0]);
    expect(io.createInvoice).toHaveBeenCalledTimes(2);
  });

  it('asks again for an invoice that could not be fetched', async () => {
    const io = fakeIo();
    io.createInvoice.mockRejectedValueOnce(new Error('Provider down'));
    const run = new TipRun(payments, io);

    await run.prepare(0);
    expect(run.getPayments()[0]).toMatchObject({
      status: 'failed',
      error: 'Provider down',
    });

    await run.prepare(0);
    expect(statuses(run)).toEqual(['ready', 'waiting']);
  });

  it('fetches one invoice when asked twice at once', async () => {
    const io = fakeIo();
    const run = new TipRun(payments, io);

    await Promise.all([run.prepare(0), run.prepare(0)]);

    expect(io.createInvoice).toHaveBeenCalledTimes(1);
  });

  it('starts no further payment after the screen is closed', async () => {
    const run = new TipRun(payments, fakeIo());

    await run.payAll(async () => run.stop());

    expect(statuses(run)).toEqual(['paid', 'waiting']);
  });

  it('marks a payment paid when it is confirmed', async () => {
    const io = fakeIo();
    io.watchInvoice.mockResolvedValue(undefined);
    io.createInvoice.mockResolvedValue({
      bolt11: 'lnbc',
      zap: null,
      verifyUrl: 'https://wallet.example/verify/1',
    });
    const run = new TipRun(payments, io);

    await run.prepare(0);

    await vi.waitFor(() => expect(statuses(run)[0]).toBe('paid'));
  });

  it('does not pay again what the payer says they sent', async () => {
    const run = new TipRun(payments, fakeIo());
    const pay = vi.fn(async () => undefined);
    await run.prepare(0);
    run.markSent(0);

    await run.payAll(pay);

    expect(statuses(run)).toEqual(['sent', 'paid']);
    expect(pay).toHaveBeenCalledTimes(1);
  });

  it('gets a new invoice for a failed payment on request', async () => {
    const run = new TipRun(payments, fakeIo());
    await run.payAll(async () => Promise.reject(new Error('Expired')));
    const first = run.getPayments()[0].invoice?.bolt11;

    await run.renewInvoice(0);

    expect(statuses(run)[0]).toBe('ready');
    expect(run.getPayments()[0].invoice?.bolt11).not.toBe(first);
  });
});

describe('currentPaymentIndex', () => {
  const at = (first: TipPayment['status'], second: TipPayment['status']) => [
    { ...payments[0], status: first },
    { ...payments[1], status: second },
  ];

  it('follows a running payment, else the chosen open one', () => {
    expect(currentPaymentIndex(at('failed', 'paying'), 0)).toBe(1);
    expect(currentPaymentIndex(at('failed', 'waiting'), 1)).toBe(1);
    expect(currentPaymentIndex(at('paid', 'waiting'), 0)).toBe(1);
    expect(currentPaymentIndex(at('paid', 'sent'), null)).toBe(-1);
  });
});

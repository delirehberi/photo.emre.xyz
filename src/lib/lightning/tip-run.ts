/**
 * The state of one tip: one payment per recipient. It lives outside the payment
 * screen, so closing the screen loses nothing and nobody is paid twice.
 */

import { isConfirmable, type TipInvoice } from './tip-invoice';
import type { TipRecipient } from '../nostr/tip-recipients';

export type TipPaymentStatus =
  | 'waiting'
  | 'preparing'
  | 'ready'
  | 'paying'
  | 'paid'
  /** The payer says they paid, but nothing can confirm it */
  | 'sent'
  | 'failed'
  /** No Lightning address */
  | 'unpayable';

export interface TipPayment {
  recipient: TipRecipient;
  sats: number;
  status: TipPaymentStatus;
  invoice?: TipInvoice;
  error?: string;
}

export interface TipRunIo {
  createInvoice: (
    recipient: TipRecipient,
    amountSats: number,
  ) => Promise<TipInvoice>;
  watchInvoice: (
    invoice: TipInvoice,
    amountSats: number,
    signal: AbortSignal,
  ) => Promise<void>;
}

export type PayInvoice = (bolt11: string) => Promise<unknown>;

const DONE: ReadonlySet<TipPaymentStatus> = new Set([
  'paid',
  'sent',
  'unpayable',
]);

export function isUnfinished({ status }: TipPayment): boolean {
  return !DONE.has(status);
}

/**
 * The payment to show: one being paid, else the chosen one while it is open,
 * else the first open one. -1 when nothing is left to pay.
 */
export function currentPaymentIndex(
  payments: readonly TipPayment[],
  selected: number | null,
): number {
  const paying = payments.findIndex(({ status }) => status === 'paying');
  if (paying >= 0) return paying;
  if (selected !== null && isUnfinished(payments[selected])) return selected;
  return payments.findIndex(isUnfinished);
}

function errorMessage(error: unknown): string {
  return error instanceof Error ? error.message : String(error);
}

export class TipRun {
  private readonly listeners = new Set<() => void>();
  private readonly watchers = new Map<number, AbortController>();
  private readonly preparing = new Map<number, Promise<void>>();
  private walletBusy = false;
  private stopRequested = false;

  constructor(
    private payments: readonly TipPayment[],
    private readonly io: TipRunIo,
  ) {}

  subscribe = (listener: () => void): (() => void) => {
    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
  };

  getPayments = (): readonly TipPayment[] => this.payments;

  /** Gets an invoice. An existing one is reused: it can only be paid once. */
  async prepare(index: number): Promise<void> {
    const { status, invoice } = this.payments[index];
    if (status !== 'waiting' && status !== 'failed') {
      return this.preparing.get(index);
    }
    if (invoice) {
      this.update(index, { status: 'ready', error: undefined });
      return;
    }
    const request = this.requestInvoice(index);
    this.preparing.set(index, request);
    try {
      await request;
    } finally {
      this.preparing.delete(index);
    }
  }

  /**
   * Pays everyone still unpaid, one after another, with a connected wallet,
   * starting with the payment on screen.
   */
  async payAll(pay: PayInvoice, first = 0): Promise<void> {
    if (this.walletBusy) return;
    this.walletBusy = true;
    this.stopRequested = false;
    try {
      const count = this.payments.length;
      for (let step = 0; step < count && !this.stopRequested; step++) {
        const index = (first + step) % count;
        if (isUnfinished(this.payments[index])) await this.payOne(index, pay);
      }
    } finally {
      this.walletBusy = false;
    }
  }

  /** Starts no further wallet payment; one already sent cannot be recalled. */
  stop(): void {
    this.stopRequested = true;
  }

  markSent(index: number): void {
    const { status, invoice } = this.payments[index];
    if (invoice && (status === 'ready' || status === 'failed')) {
      this.update(index, { status: 'sent', error: undefined });
    }
  }

  /** Shows the same invoice again after `markSent`. */
  reopen(index: number): void {
    if (this.payments[index].status === 'sent') {
      this.update(index, { status: 'ready' });
    }
  }

  /** Replaces a failed payment's invoice, for example an expired one. */
  renewInvoice(index: number): Promise<void> {
    if (this.payments[index].status !== 'failed') return Promise.resolve();
    this.watchers.get(index)?.abort();
    this.update(index, { invoice: undefined });
    return this.prepare(index);
  }

  dispose(): void {
    this.stop();
    this.watchers.forEach((watcher) => watcher.abort());
  }

  private async requestInvoice(index: number): Promise<void> {
    const { recipient, sats } = this.payments[index];
    this.update(index, { status: 'preparing', error: undefined });
    try {
      const invoice = await this.io.createInvoice(recipient, sats);
      this.update(index, { status: 'ready', invoice });
      this.watch(index, invoice);
    } catch (error) {
      this.update(index, { status: 'failed', error: errorMessage(error) });
    }
  }

  private watch(index: number, invoice: TipInvoice): void {
    if (!isConfirmable(invoice)) return;
    const watcher = new AbortController();
    this.watchers.set(index, watcher);
    this.io
      .watchInvoice(invoice, this.payments[index].sats, watcher.signal)
      .then(() => this.update(index, { status: 'paid', error: undefined }))
      .catch((error) => {
        // Unconfirmed is not unpaid: the status stays as it is.
        if (!watcher.signal.aborted) {
          console.warn('Payment confirmation status:', error);
        }
      });
  }

  private async payOne(index: number, pay: PayInvoice): Promise<void> {
    await this.prepare(index);
    const { status, invoice } = this.payments[index];
    if (status !== 'ready' || !invoice || this.stopRequested) return;
    this.update(index, { status: 'paying' });
    try {
      await pay(invoice.bolt11);
      this.update(index, { status: 'paid' });
    } catch (error) {
      // A confirmation may have arrived even though the wallet reports failure.
      if (this.payments[index].status === 'paying') {
        this.update(index, { status: 'failed', error: errorMessage(error) });
      }
    }
  }

  private update(index: number, change: Partial<TipPayment>): void {
    this.payments = this.payments.map((payment, i) =>
      i === index ? { ...payment, ...change } : payment,
    );
    this.listeners.forEach((listener) => listener());
  }
}

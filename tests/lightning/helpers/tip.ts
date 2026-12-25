import { vi } from 'vitest';
import type { TipInvoice } from '../../../src/lib/lightning/tip-invoice';
import type { TipRecipient } from '../../../src/lib/nostr/tip-recipients';
import { invoiceFor } from './zap';

export const ana: TipRecipient = {
  name: 'Ana',
  share: 0.8,
  lightningAddress: 'ana@wallet.example',
};

export const emre: TipRecipient = {
  name: 'Emre',
  share: 0.2,
  pubkey: 'e'.repeat(64),
  lightningAddress: 'emre@wallet.example',
};

export const METADATA = {
  callback: 'https://wallet.example/callback',
  minSendable: 1000,
  maxSendable: 1_000_000_000,
  metadata: '',
  tag: 'payRequest',
};

export function plainInvoice(sats: number, id = 'q'): TipInvoice {
  return { bolt11: invoiceFor(sats, id), zap: null, verifyUrl: null };
}

/** Invoices are numbered so a test can tell a reused one from a new one. */
export function fakeIo() {
  let issued = 0;
  return {
    createInvoice: vi.fn(async (_recipient: TipRecipient, sats: number) =>
      plainInvoice(sats, 'qpzry9'[issued++]),
    ),
    watchInvoice: vi.fn(
      (): Promise<void> => new Promise<void>(() => undefined),
    ),
  };
}

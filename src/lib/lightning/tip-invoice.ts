/** Invoices for tipping one recipient of a photo, and their confirmation. */

import type { NostrSigner } from '../nostr/signer/types';
import type { TipRecipient } from '../nostr/tip-recipients';
import { requestInvoice, type RequestedInvoice } from './invoice';
import { createZapInvoice, resolveLnurlEndpoint, type SentZap } from './lnurl';
import { waitForZapReceipt } from './settlement';
import { createTemporarySigner } from './temporary-signer';
import { waitForVerifiedPayment } from './verify';
import type { ZapPhotoTarget } from './zap-request';

const TIP_ACTION = 'photo_tip';

export interface TipInvoice extends RequestedInvoice {
  /** Set when a zap receipt will announce the payment */
  zap: SentZap | null;
}

export interface TipContext {
  photo: ZapPhotoTarget;
  memo: string;
  /** The logged-in user's signer; null pays with a temporary key */
  signer: Pick<NostrSigner, 'type' | 'signEvent'> | null;
}

/**
 * Recipients known by public key get a zap; a bare Lightning address gets a
 * plain LNURL-pay invoice, as there is nobody to address a zap to.
 */
export async function createTipInvoice(
  { pubkey, lightningAddress }: TipRecipient,
  amountSats: number,
  { photo, memo, signer }: TipContext,
): Promise<TipInvoice> {
  if (!lightningAddress) {
    throw new Error('A recipient Lightning Address is required to pay.');
  }
  if (!pubkey) {
    const metadata = await resolveLnurlEndpoint(lightningAddress);
    return { ...(await requestInvoice(metadata, amountSats)), zap: null };
  }

  const canSign = signer && signer.type !== 'readOnly';
  const { bolt11, verifyUrl, zap } = await createZapInvoice({
    ...photo,
    signer: canSign ? signer : createTemporarySigner(),
    amountSats,
    action: TIP_ACTION,
    recipientLud16: lightningAddress,
    recipientPubkey: pubkey,
    memo,
  });
  return { bolt11, verifyUrl, zap };
}

export function isConfirmable({ zap, verifyUrl }: TipInvoice): boolean {
  return Boolean(zap || verifyUrl);
}

/** Resolves when the zap receipt or the provider says the invoice is paid. */
export async function watchTipInvoice(
  { bolt11, zap, verifyUrl }: TipInvoice,
  amountSats: number,
  signal: AbortSignal,
): Promise<void> {
  const confirmations: Promise<unknown>[] = [];
  if (zap) {
    confirmations.push(
      waitForZapReceipt({
        ...zap,
        bolt11,
        expectedAmountSats: amountSats,
        payerPubkey: zap.zapRequest.pubkey,
        signal,
      }),
    );
  }
  if (verifyUrl) {
    confirmations.push(waitForVerifiedPayment({ verifyUrl, bolt11, signal }));
  }
  await Promise.any(confirmations);
}

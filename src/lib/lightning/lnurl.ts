/**
 * LNURL-pay & NIP-57 Zap Request Generator
 * photo.emre.xyz
 *
 * Resolves LUD-16 endpoints, signs NIP-57 zap requests with active signer,
 * fetches BOLT-11 invoices, and renders high-contrast QR codes.
 */

import QRCode from 'qrcode';
import { bech32 } from '@scure/base';
import { isHex32 } from 'nostr-tools/utils';
import type { NostrEvent } from '../nostr/types';
import type { NostrSigner } from '../nostr/signer/types';
import { LIGHTNING_TIMEOUTS } from './config';
import {
  assertSendableAmount,
  requestInvoice,
  type RequestedInvoice,
} from './invoice';
import {
  LNURL_MAX_LENGTH,
  createZapRequestTemplate,
  type ZapPhotoTarget,
} from './zap-request';
import type { LNURLPayMetadata, MonetizedAction } from './types';

export {
  createZapRequestTemplate,
  type ZapPhotoTarget,
  type ZapRequestTemplateParams,
} from './zap-request';

/**
 * Decodes a bech32-encoded LNURL string into its original HTTPS endpoint URL.
 */
export function decodeLnurl(lnurl: string): string {
  const clean = lnurl.trim();
  if (clean.toLowerCase().startsWith('lnurl1')) {
    const { words } = bech32.decode(
      clean.toLowerCase() as `${string}1${string}`,
      LNURL_MAX_LENGTH,
    );
    const bytes = bech32.fromWords(words);
    return new TextDecoder().decode(Uint8Array.from(bytes));
  }
  return clean;
}

/**
 * Transforms a Lightning Address (LUD-16: user@domain.com) or bech32 LNURL (LUD-06)
 * into its LNURL-pay endpoint URL.
 */
export function getLnurlPayUrl(addressOrLnurl: string): string {
  const clean = addressOrLnurl.trim();
  if (clean.toLowerCase().startsWith('lnurl1')) {
    return decodeLnurl(clean);
  }
  if (clean.startsWith('http://') || clean.startsWith('https://')) {
    return clean;
  }

  const parts = clean.toLowerCase().split('@');
  if (parts.length !== 2 || !parts[0] || !parts[1]) {
    throw new Error(
      `Invalid Lightning Address format: "${addressOrLnurl}". Expected format: user@domain.com or lnurl1...`,
    );
  }

  const [username, domain] = parts;
  return `https://${domain}/.well-known/lnurlp/${username}`;
}

/**
 * Resolves LNURL-pay metadata from a given LUD-16 address.
 */
export async function resolveLnurlEndpoint(
  lud16: string,
): Promise<LNURLPayMetadata> {
  const url = getLnurlPayUrl(lud16);

  const response = await fetch(url, {
    headers: {
      Accept: 'application/json',
    },
    signal: AbortSignal.timeout(LIGHTNING_TIMEOUTS.LNURL_REQUEST_MS),
  });

  if (!response.ok) {
    throw new Error(
      `LNURL-pay resolution failed for ${lud16}: HTTP ${response.status} ${response.statusText}`,
    );
  }

  const data = (await response.json()) as Partial<LNURLPayMetadata> & {
    status?: string;
    reason?: string;
  };

  if (data.status === 'ERROR') {
    throw new Error(
      `LNURL provider error for ${lud16}: ${data.reason || 'Unknown error'}`,
    );
  }

  if (!data.callback || typeof data.callback !== 'string') {
    throw new Error(
      `LNURL metadata response missing "callback" URL for ${lud16}`,
    );
  }

  if (
    typeof data.minSendable !== 'number' ||
    typeof data.maxSendable !== 'number'
  ) {
    throw new Error(
      `LNURL metadata response missing sendable limits for ${lud16}`,
    );
  }

  return {
    callback: data.callback,
    minSendable: data.minSendable,
    maxSendable: data.maxSendable,
    metadata: data.metadata || '',
    tag: data.tag || 'payRequest',
    allowsNostr: Boolean(data.allowsNostr),
    nostrPubkey: data.nostrPubkey,
  };
}

export interface FetchZapInvoiceParams extends ZapPhotoTarget {
  /** The user's signer, or a temporary key for a payment without login */
  signer: Pick<NostrSigner, 'type' | 'signEvent'>;
  amountSats: number;
  action: MonetizedAction | string;
  recipientLud16: string;
  recipientPubkey: string;
  memo?: string;
  relays?: readonly string[] | string[];
}

/** What is needed to recognise the receipt of a zap. */
export interface SentZap {
  zapRequest: NostrEvent;
  /** The LNURL provider's `nostrPubkey`, the only valid receipt author */
  receiptPubkey: string;
}

export interface ZapInvoiceResult extends RequestedInvoice {
  /** `null` when the provider has no zap support: a plain payment, no receipt */
  zap: SentZap | null;
  amountSats: number;
  recipientLud16: string;
}

async function signZap(
  params: FetchZapInvoiceParams,
  { allowsNostr, nostrPubkey }: LNURLPayMetadata,
): Promise<SentZap | null> {
  if (!allowsNostr || !nostrPubkey || !isHex32(nostrPubkey)) return null;

  const template = createZapRequestTemplate({
    ...params,
    action: params.action as MonetizedAction,
    lnurlEndpoint: getLnurlPayUrl(params.recipientLud16),
  });

  return {
    zapRequest: await params.signer.signEvent(template),
    receiptPubkey: nostrPubkey,
  };
}

/**
 * Fetches a BOLT-11 invoice for a recipient, attaching a signed NIP-57 zap
 * request when the recipient's LNURL provider supports zaps.
 */
export async function createZapInvoice(
  params: FetchZapInvoiceParams,
): Promise<ZapInvoiceResult> {
  const { signer, amountSats, recipientLud16, recipientPubkey } = params;

  if (!signer || signer.type === 'readOnly') {
    throw new Error(
      'An active authenticated Nostr signer is required to generate a payment invoice.',
    );
  }

  // Never substitute another recipient: the sats would go to the wrong person
  if (!recipientLud16?.trim()) {
    throw new Error('A recipient Lightning Address is required to pay.');
  }
  if (!recipientPubkey?.trim()) {
    throw new Error('A recipient public key is required to pay.');
  }

  const metadata = await resolveLnurlEndpoint(recipientLud16);
  // Before signing, so the user's signer is not asked for nothing
  assertSendableAmount(amountSats, metadata);

  const zap = await signZap(params, metadata);
  const invoice = await requestInvoice(
    metadata,
    amountSats,
    zap ? JSON.stringify(zap.zapRequest) : undefined,
  );

  return { ...invoice, zap, amountSats, recipientLud16 };
}

/**
 * Generates an SVG or PNG data URL for rendering a BOLT-11 invoice QR code.
 */
export async function generateInvoiceQrDataUrl(
  bolt11: string,
  width = 280,
): Promise<string> {
  const clean = bolt11.trim();
  if (!clean) {
    throw new Error('Cannot generate QR code for empty invoice');
  }

  return QRCode.toDataURL(clean.toUpperCase(), {
    margin: 2,
    width,
    color: {
      dark: '#000000',
      light: '#ffffff',
    },
    errorCorrectionLevel: 'M',
  });
}

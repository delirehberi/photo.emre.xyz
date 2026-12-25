/**
 * LNURL-pay invoice request (LUD-06), shared by zaps and plain payments.
 * Callback URLs and answers come from other people's servers.
 */

import { nip57 } from 'nostr-tools';
import { LIGHTNING_TIMEOUTS } from './config';
import type { LNURLPayMetadata } from './types';

export interface RequestedInvoice {
  bolt11: string;
  /** LUD-21 URL telling whether the invoice is paid, when the provider has one */
  verifyUrl: string | null;
}

interface CallbackResponse {
  status?: string;
  reason?: string;
  pr?: string;
  verify?: unknown;
}

/** The URL when it is a valid `https` one, otherwise null. */
export function toHttpsUrl(value: unknown): URL | null {
  if (typeof value !== 'string' || !URL.canParse(value)) return null;
  const url = new URL(value);
  return url.protocol === 'https:' ? url : null;
}

export function assertSendableAmount(
  amountSats: number,
  { minSendable, maxSendable }: LNURLPayMetadata,
): void {
  if (amountSats * 1000 < minSendable) {
    throw new Error(
      `Amount (${amountSats} sats) is below recipient minimum sendable limit (${minSendable / 1000} sats)`,
    );
  }

  if (amountSats * 1000 > maxSendable) {
    throw new Error(
      `Amount (${amountSats} sats) exceeds recipient maximum sendable limit (${maxSendable / 1000} sats)`,
    );
  }
}

async function callCallback(url: URL): Promise<CallbackResponse> {
  const response = await fetch(url.toString(), {
    headers: { Accept: 'application/json' },
    signal: AbortSignal.timeout(LIGHTNING_TIMEOUTS.LNURL_REQUEST_MS),
  });

  if (!response.ok) {
    throw new Error(
      `Failed to fetch invoice from LNURL callback: HTTP ${response.status} ${response.statusText}`,
    );
  }

  const data = (await response.json()) as CallbackResponse;
  if (data.status === 'ERROR') {
    throw new Error(
      `LNURL callback returned error: ${data.reason || 'Unknown error'}`,
    );
  }
  return data;
}

/**
 * Asks the provider for an invoice of exactly `amountSats`. An invoice for any
 * other amount is rejected: a connected wallet would pay it unseen.
 */
export async function requestInvoice(
  metadata: LNURLPayMetadata,
  amountSats: number,
  zapRequestJson?: string,
): Promise<RequestedInvoice> {
  assertSendableAmount(amountSats, metadata);

  const url = toHttpsUrl(metadata.callback);
  if (!url) throw new Error('LNURL callback must be an https URL');
  url.searchParams.set('amount', Math.round(amountSats * 1000).toString());
  if (zapRequestJson) url.searchParams.set('nostr', zapRequestJson);

  const { pr, verify } = await callCallback(url);
  if (!pr || typeof pr !== 'string') {
    throw new Error(
      'LNURL callback did not return a valid BOLT-11 invoice (pr)',
    );
  }
  if (nip57.getSatoshisAmountFromBolt11(pr) !== amountSats) {
    throw new Error(
      `LNURL callback returned an invoice that is not for ${amountSats} sats`,
    );
  }

  return { bolt11: pr, verifyUrl: toHttpsUrl(verify)?.toString() ?? null };
}

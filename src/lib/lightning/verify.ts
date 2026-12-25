/** LUD-21: asking the LNURL provider whether an invoice has been paid. */

import { LIGHTNING_TIMEOUTS } from './config';

interface VerifyResponse {
  status?: string;
  settled?: unknown;
  pr?: unknown;
}

export interface VerifyOptions {
  verifyUrl: string;
  bolt11: string;
  signal: AbortSignal;
  intervalMs?: number;
  timeoutMs?: number;
}

function pause(ms: number, signal: AbortSignal): Promise<void> {
  return new Promise((resolve) => {
    const finish = () => {
      clearTimeout(timer);
      signal.removeEventListener('abort', finish);
      resolve();
    };
    const timer = setTimeout(finish, ms);
    signal.addEventListener('abort', finish);
  });
}

async function isSettled({
  verifyUrl,
  bolt11,
  signal,
}: VerifyOptions): Promise<boolean> {
  try {
    const response = await fetch(verifyUrl, {
      headers: { Accept: 'application/json' },
      signal,
    });
    const data = (await response.json()) as VerifyResponse;
    const sameInvoice =
      typeof data.pr !== 'string' ||
      data.pr.toLowerCase() === bolt11.toLowerCase();
    return data.status === 'OK' && data.settled === true && sameInvoice;
  } catch (error) {
    // A failed poll says nothing about the payment: ask again.
    if (!signal.aborted) console.warn('Payment verify request failed:', error);
    return false;
  }
}

/** Resolves once the provider reports the invoice as paid. */
export async function waitForVerifiedPayment(
  options: VerifyOptions,
): Promise<void> {
  const {
    signal,
    intervalMs = LIGHTNING_TIMEOUTS.VERIFY_INTERVAL_MS,
    timeoutMs = LIGHTNING_TIMEOUTS.INVOICE_POLL_MS,
  } = options;
  const deadline = Date.now() + timeoutMs;

  while (!signal.aborted && Date.now() < deadline) {
    if (await isSettled(options)) return;
    await pause(intervalMs, signal);
  }
  throw new Error('Payment was not confirmed by the provider');
}

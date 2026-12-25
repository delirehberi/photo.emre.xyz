/** Splits a tip and checks every recipient's limits before anything is paid. */

import type { TipRecipient } from '../nostr/tip-recipients';
import { resolveLnurlEndpoint } from './lnurl';
import { splitTipAmount } from './tip-split';
import type { TipPayment } from './tip-run';
import type { LNURLPayMetadata } from './types';

export interface TipLimitProblem {
  kind: 'belowMinimum' | 'aboveMaximum';
  name: string;
  /** What this recipient would get, and the limit it breaks */
  sats: number;
  limitSats: number;
}

export type TipPlan =
  | { ok: true; payments: TipPayment[] }
  | { ok: false; problem: TipLimitProblem };

type Resolve = (address: string) => Promise<LNURLPayMetadata>;

function findLimitProblem(
  { recipient: { name }, sats }: TipPayment,
  { minSendable, maxSendable }: LNURLPayMetadata,
): TipLimitProblem | null {
  if (sats < 1 || sats * 1000 < minSendable) {
    const limitSats = Math.max(Math.ceil(minSendable / 1000), 1);
    return { kind: 'belowMinimum', name, sats, limitSats };
  }
  if (sats * 1000 > maxSendable) {
    const limitSats = Math.floor(maxSendable / 1000);
    return { kind: 'aboveMaximum', name, sats, limitSats };
  }
  return null;
}

async function checkPayment(
  payment: TipPayment,
  resolve: Resolve,
): Promise<TipPayment | TipLimitProblem> {
  const address = payment.recipient.lightningAddress;
  if (!address) return { ...payment, status: 'unpayable' };
  try {
    return findLimitProblem(payment, await resolve(address)) ?? payment;
  } catch (error) {
    // Their part stays theirs: it is shown as failed and can be retried.
    const message = error instanceof Error ? error.message : String(error);
    return { ...payment, status: 'failed', error: message };
  }
}

/**
 * Each recipient keeps their own part, payable or not. Returns the first limit
 * a part breaks, so the payer can change the amount before paying anyone.
 */
export async function planTip(
  recipients: TipRecipient[],
  totalSats: number,
  resolve: Resolve = resolveLnurlEndpoint,
): Promise<TipPlan> {
  const amounts = splitTipAmount(
    totalSats,
    recipients.map(({ share }) => share),
  );
  const checked = await Promise.all(
    recipients.map((recipient, i) =>
      checkPayment({ recipient, sats: amounts[i], status: 'waiting' }, resolve),
    ),
  );
  const problem = checked.find(
    (result): result is TipLimitProblem => 'kind' in result,
  );
  if (problem) return { ok: false, problem };
  return { ok: true, payments: checked as TipPayment[] };
}

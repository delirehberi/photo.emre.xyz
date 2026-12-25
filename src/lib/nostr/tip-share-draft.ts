/**
 * Turns the upload form's "Who took these photos?" answer into a PhotoCredit,
 * checking that every recipient can actually be paid before anything is
 * published. Kept apart from tip-shares.ts so reading events does not pull in
 * the Lightning client.
 */

import { resolveLnurlEndpoint } from '../lightning/lnurl';
import { DEFAULT_RELAYS, NOSTR_KINDS } from './config';
import { npubToHex } from './keys';
import { getSharedRelayPool } from './pool';
import { parseProfileEvent } from './schemas/profile';
import {
  MAX_TIP_SHARES,
  PROFILE_RELAY_HINT,
  TOTAL_SHARE_PERCENT,
  normalizeLightningAddress,
} from './tip-shares';
import type { PhotoCredit, TipShare } from './types';

const PROFILE_TIMEOUT_MS = 4000;
const LNURL_TIMEOUT_MS = 8000;

export interface ShareDraft {
  recipient: string;
  /** Typed by the uploader; only used for Lightning addresses. */
  name: string;
  percent: string;
}

export interface TipDraft {
  mode: 'uploader' | 'other';
  /** The first row is the photographer. */
  rows: ShareDraft[];
}

export type TipShareErrorCode =
  | 'recipientCount'
  | 'recipient'
  | 'name'
  | 'percent'
  | 'total'
  | 'duplicate'
  | 'noLightning'
  | 'unreachable';

export class TipShareError extends Error {
  constructor(
    readonly code: TipShareErrorCode,
    /** 1-based row. The typed value is left out: it may be a pasted secret. */
    readonly row?: number,
  ) {
    super(`Invalid tip shares: ${code}`);
    this.name = 'TipShareError';
  }
}

export interface PayabilityChecks {
  findLightningAddress: (pubkey: string) => Promise<string | null>;
  resolveEndpoint: (address: string) => Promise<unknown>;
}

async function findProfileLightningAddress(
  pubkey: string,
): Promise<string | null> {
  const event = await getSharedRelayPool().queryOne(
    DEFAULT_RELAYS,
    { kinds: [NOSTR_KINDS.METADATA], authors: [pubkey] },
    { timeoutMs: PROFILE_TIMEOUT_MS },
  );
  if (!event) return null;
  const { lud16, lud06 } = parseProfileEvent(event);
  const lnurl = lud06?.toLowerCase().startsWith('lnurl1') ? lud06 : null;
  return normalizeLightningAddress(lud16) ?? lnurl;
}

const DEFAULT_CHECKS: PayabilityChecks = {
  findLightningAddress: findProfileLightningAddress,
  resolveEndpoint: resolveLnurlEndpoint,
};

export function initialTipDraft(): TipDraft {
  return {
    mode: 'uploader',
    rows: [{ recipient: '', name: '', percent: String(TOTAL_SHARE_PERCENT) }],
  };
}

/** Appends a recipient, pre-filled with whatever share is still unassigned. */
export function addShareRow(draft: TipDraft, recipient = ''): TipDraft {
  if (draft.rows.length >= MAX_TIP_SHARES) return draft;
  const assigned = draft.rows.reduce(
    (sum, row) => sum + (Number(row.percent) || 0),
    0,
  );
  const percent = String(Math.max(TOTAL_SHARE_PERCENT - assigned, 0));
  return { ...draft, rows: [...draft.rows, { recipient, name: '', percent }] };
}

function parseRecipient(row: ShareDraft, weight: number, index: number) {
  const value = row.recipient.trim().replace(/^nostr:/i, '');
  if (value.startsWith('npub1')) {
    try {
      const pubkey = npubToHex(value);
      const relay = PROFILE_RELAY_HINT;
      return { type: 'nostr', pubkey, relay, weight } satisfies TipShare;
    } catch {
      throw new TipShareError('recipient', index);
    }
  }

  const address = normalizeLightningAddress(value);
  if (!address) throw new TipShareError('recipient', index);
  const name = row.name.trim();
  if (!name) throw new TipShareError('name', index);
  return { type: 'lightning', address, name, weight } satisfies TipShare;
}

function parseRows(rows: ShareDraft[]): TipShare[] {
  if (rows.length === 0 || rows.length > MAX_TIP_SHARES) {
    throw new TipShareError('recipientCount');
  }
  const shares = rows.map((row, i) => {
    const weight = Number(row.percent);
    if (!Number.isInteger(weight) || weight < 1) {
      throw new TipShareError('percent', i + 1);
    }
    return parseRecipient(row, weight, i + 1);
  });

  const total = shares.reduce((sum, share) => sum + share.weight, 0);
  if (total !== TOTAL_SHARE_PERCENT) throw new TipShareError('total');

  const recipients = shares.map((share) =>
    share.type === 'nostr' ? share.pubkey : share.address,
  );
  if (new Set(recipients).size !== recipients.length) {
    throw new TipShareError('duplicate');
  }
  return shares;
}

// resolveLnurlEndpoint takes no abort signal, so bound the wait here.
function withTimeout<T>(promise: Promise<T>): Promise<T> {
  let timer: ReturnType<typeof setTimeout>;
  const timeout = new Promise<never>((_, reject) => {
    timer = setTimeout(
      () => reject(new Error('LNURL endpoint timed out')),
      LNURL_TIMEOUT_MS,
    );
  });
  return Promise.race([promise, timeout]).finally(() => clearTimeout(timer));
}

async function assertPayable(
  share: TipShare,
  row: number,
  checks: PayabilityChecks,
): Promise<void> {
  const address =
    share.type === 'lightning'
      ? share.address
      : await checks.findLightningAddress(share.pubkey);
  if (!address) throw new TipShareError('noLightning', row);
  try {
    await withTimeout(checks.resolveEndpoint(address));
  } catch {
    throw new TipShareError('unreachable', row);
  }
}

export async function resolveTipDraft(
  draft: TipDraft,
  checks: PayabilityChecks = DEFAULT_CHECKS,
): Promise<PhotoCredit> {
  if (draft.mode === 'uploader') return { kind: 'uploader' };

  const shares = parseRows(draft.rows);
  await Promise.all(
    shares.map((share, i) => assertPayable(share, i + 1, checks)),
  );
  return { kind: 'shares', shares, photographerIsFirst: true };
}

/**
 * Photographer credit and tip share tags for Kind 20 and Kind 1063 events.
 * Tag format: docs/PHOTO_CREDIT_TAGS.md
 */

import { GLOBAL_RELAYS } from './config';
import { sanitizePubkey, sanitizeText } from './sanitizer';
import type { PhotoCredit, TipShare } from './types';

export const MAX_TIP_SHARES = 3;
export const TOTAL_SHARE_PERCENT = 100;

/** Relay hint written into `zap` tags: the public profile directory. */
export const PROFILE_RELAY_HINT: string = GLOBAL_RELAYS[0];

const CREDIT_TAG = 'credit';
const CREDIT_UPLOADER = 'uploader';
const CREDIT_OTHER = 'other';
const NOSTR_SHARE_TAG = 'zap';
const LIGHTNING_SHARE_TAG = 'lnsplit';
const MAX_NAME_LENGTH = 100;

// Strict on purpose: the address becomes part of a URL the viewer's browser
// fetches, so no scheme, path, port, query or IP literal may get through.
const LIGHTNING_ADDRESS =
  /^[a-z0-9._+-]{1,64}@(?:[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z]{2,63}$/;
const WEIGHT = /^\d{1,7}(?:\.\d{1,6})?$/;

export function normalizeLightningAddress(value: unknown): string | null {
  if (typeof value !== 'string') return null;
  const clean = value.trim().toLowerCase();
  return LIGHTNING_ADDRESS.test(clean) ? clean : null;
}

function parseWeight(value: string | undefined): number | null {
  if (value === undefined || !WEIGHT.test(value.trim())) return null;
  const weight = Number(value);
  return weight > 0 ? weight : null;
}

function parseRelayHint(value: string | undefined): string {
  const clean = value?.trim() ?? '';
  return clean.startsWith('wss://') || clean.startsWith('ws://') ? clean : '';
}

function parseNostrShare(tag: string[], equalSplit: boolean): TipShare | null {
  const pubkey = sanitizePubkey(tag[1]);
  const weight = equalSplit ? 1 : parseWeight(tag[3]);
  if (!pubkey || weight === null) return null;
  return { type: 'nostr', pubkey, relay: parseRelayHint(tag[2]), weight };
}

function parseLightningShare(tag: string[]): TipShare | null {
  const address = normalizeLightningAddress(tag[1]);
  const weight = parseWeight(tag[2]);
  const name = sanitizeText(tag[3], MAX_NAME_LENGTH);
  if (!address || weight === null || !name) return null;
  return { type: 'lightning', address, weight, name };
}

function isShareTag(tag: string[]): boolean {
  return tag[0] === NOSTR_SHARE_TAG || tag[0] === LIGHTNING_SHARE_TAG;
}

/**
 * A tag that gives its recipient nothing on purpose: a zero weight, or (NIP-57)
 * a `zap` tag without a weight next to weighted ones. Leaving it out moves no
 * money to the others.
 */
function isZeroShare(tag: string[], equalSplit: boolean): boolean {
  if (tag[0] === LIGHTNING_SHARE_TAG) return tag[2] === '0';
  return tag[3] === '0' || (!equalSplit && tag[3] === undefined);
}

/**
 * Reads the credit recorded on a photo event. Relay data is untrusted, so
 * unusable tags are dropped and the split is marked incomplete. Returns
 * undefined when nothing was recorded.
 */
export function parsePhotoCredit(tags: string[][]): PhotoCredit | undefined {
  const usable = tags.filter((tag) => Array.isArray(tag));
  const marker = usable.find((tag) => tag[0] === CREDIT_TAG)?.[1];
  const shareTags = usable.filter(isShareTag);
  // NIP-57: when no `zap` tag carries a weight, the split is equal.
  const equalSplit = shareTags.every(
    (tag) => tag[0] === NOSTR_SHARE_TAG && tag[3] === undefined,
  );
  const parsed = shareTags.map((tag) =>
    tag[0] === NOSTR_SHARE_TAG
      ? parseNostrShare(tag, equalSplit)
      : parseLightningShare(tag),
  );
  const shares = parsed.filter((share): share is TipShare => share !== null);

  const incomplete =
    shares.length > MAX_TIP_SHARES ||
    (marker === CREDIT_OTHER && shares.length === 0) ||
    shareTags.some(
      (tag, index) => !parsed[index] && !isZeroShare(tag, equalSplit),
    );

  if (shares.length === 0 && !incomplete) {
    return marker === CREDIT_UPLOADER ? { kind: 'uploader' } : undefined;
  }
  return {
    kind: 'shares',
    shares: shares.slice(0, MAX_TIP_SHARES),
    photographerIsFirst: marker === CREDIT_OTHER && Boolean(parsed[0]),
    ...(incomplete && { incomplete }),
  };
}

function toShareTag(share: TipShare): string[] {
  const tag =
    share.type === 'nostr'
      ? [NOSTR_SHARE_TAG, share.pubkey, share.relay, String(share.weight)]
      : [LIGHTNING_SHARE_TAG, share.address, String(share.weight), share.name];
  const valid =
    share.type === 'nostr'
      ? parseNostrShare(tag, false)
      : parseLightningShare(tag);
  if (!valid || !Number.isInteger(share.weight)) {
    throw new Error('Invalid tip share recipient');
  }
  return tag;
}

/** Tags to add to a new photo event. Throws rather than publish bad shares. */
export function createPhotoCreditTags(credit?: PhotoCredit): string[][] {
  if (!credit) return [];
  if (credit.kind === 'uploader') return [[CREDIT_TAG, CREDIT_UPLOADER]];

  const { shares, photographerIsFirst, incomplete } = credit;
  if (incomplete) {
    throw new Error('Cannot publish an incomplete tip split');
  }
  if (shares.length === 0 || shares.length > MAX_TIP_SHARES) {
    throw new Error(`Tip shares need 1 to ${MAX_TIP_SHARES} recipients`);
  }
  const total = shares.reduce((sum, share) => sum + share.weight, 0);
  if (total !== TOTAL_SHARE_PERCENT) {
    throw new Error(`Tip shares must add up to ${TOTAL_SHARE_PERCENT}%`);
  }
  const marker = photographerIsFirst ? [[CREDIT_TAG, CREDIT_OTHER]] : [];
  return [...marker, ...shares.map(toShareTag)];
}

/** Credit tags of an existing event, verbatim, for republishing it. */
export function copyPhotoCreditTags(tags: string[][]): string[][] {
  return tags.filter((tag) => tag[0] === CREDIT_TAG || isShareTag(tag));
}

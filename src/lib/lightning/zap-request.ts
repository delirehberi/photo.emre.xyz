/**
 * NIP-57 Zap Request (Kind 9734) template
 * photo.emre.xyz
 */

import { bech32 } from '@scure/base';
import { DEFAULT_RELAYS } from '../nostr/config';
import type { EventTemplate } from '../nostr/types';
import type { MonetizedAction } from './types';

export const LNURL_MAX_LENGTH = 2000;

/** Encodes an URL as a bech32 `lnurl1…` value (LUD-01). */
function encodeLnurl(url: string): string {
  const words = bech32.toWords(new TextEncoder().encode(url));
  return bech32.encode('lnurl', words, LNURL_MAX_LENGTH);
}

/** Optional references linking a zap to one photo. */
export interface ZapPhotoTarget {
  /** ID of the event holding the photo (`e` tag) */
  photoEventId?: string;
  /** Album coordinate `kind:pubkey:d` (`a` tag) */
  albumCoordinate?: string;
  /** Photo file hash (`x` tag); one Kind 20 event can hold many photos */
  photoSha256?: string;
}

export interface ZapRequestTemplateParams extends ZapPhotoTarget {
  amountSats: number;
  action: MonetizedAction;
  recipientPubkey: string;
  /** The recipient's LNURL-pay URL; tagged bech32-encoded, as NIP-57 asks */
  lnurlEndpoint: string;
  memo?: string;
  relays?: readonly string[] | string[];
}

function photoTags({
  photoEventId,
  albumCoordinate,
  photoSha256,
}: ZapPhotoTarget): string[][] {
  const tags: [string, string | undefined][] = [
    ['e', photoEventId],
    ['a', albumCoordinate],
    ['x', photoSha256],
  ];
  return tags.filter((tag): tag is [string, string] => Boolean(tag[1]));
}

/**
 * Crafts an unsigned NIP-57 Zap Request (Kind 9734) EventTemplate.
 * Strictly binds the requested action and amount.
 */
export function createZapRequestTemplate(
  params: ZapRequestTemplateParams,
): EventTemplate {
  const {
    amountSats,
    action,
    recipientPubkey,
    lnurlEndpoint,
    memo = `photo.emre.xyz payment for ${action}`,
    relays = DEFAULT_RELAYS,
  } = params;

  const amountMillisats = Math.round(amountSats * 1000);

  return {
    kind: 9734,
    created_at: Math.floor(Date.now() / 1000),
    tags: [
      ['relays', ...relays],
      ['amount', amountMillisats.toString()],
      ['lnurl', encodeLnurl(lnurlEndpoint)],
      ['p', recipientPubkey],
      ['action', action],
      ...photoTags(params),
    ],
    content: memo,
  };
}

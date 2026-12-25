/**
 * Who receives a photo's tips, and the Kind 0 profiles needed to name them.
 * Credit rules: docs/PHOTO_CREDIT_TAGS.md
 */

import { NOSTR_KINDS } from './config';
import { pubkeyToNpub } from './keys';
import type { RelayPoolManager } from './pool';
import { parseProfileEvent } from './schemas/profile';
import { normalizeLightningAddress } from './tip-shares';
import type { OrganizationProfile, PhotoMetadata, TipShare } from './types';

const NPUB_HEAD_LENGTH = 9;
const NPUB_TAIL_LENGTH = 4;

/** Kind 0 profiles by lowercase hex pubkey. */
export type ProfilesByPubkey = Record<string, OrganizationProfile>;

type CreditedPhoto = Pick<PhotoMetadata, 'pubkey' | 'credit'>;

export interface TipRecipient {
  /** Profile name, the name typed for a Lightning address, or a short npub. */
  name: string;
  /** Fraction of the tip, above 0 and at most 1. */
  share: number;
  /** Set for recipients known by a Nostr public key. */
  pubkey?: string;
  lightningAddress: string | null;
}

export interface PhotoByline {
  name: string;
  /** False when only the uploader is known. */
  isPhotographer: boolean;
}

/**
 * A profile's Lightning address (LUD-16), else its bech32 LNURL (LUD-06).
 * Profiles are untrusted, so anything else counts as no address.
 */
export function profileLightningAddress(
  profile: Pick<OrganizationProfile, 'lud16' | 'lud06'> | undefined,
): string | null {
  const lud06 = profile?.lud06?.trim();
  const lnurl = lud06?.toLowerCase().startsWith('lnurl1') ? lud06 : null;
  return normalizeLightningAddress(profile?.lud16) ?? lnurl;
}

function shortNpub(pubkey: string): string {
  const npub = pubkeyToNpub(pubkey);
  return `${npub.slice(0, NPUB_HEAD_LENGTH)}…${npub.slice(-NPUB_TAIL_LENGTH)}`;
}

function nostrRecipient(
  pubkey: string,
  share: number,
  profiles: ProfilesByPubkey,
): TipRecipient {
  const profile = profiles[pubkey.toLowerCase()];
  return {
    name: profile?.displayName || shortNpub(pubkey),
    share,
    pubkey: pubkey.toLowerCase(),
    lightningAddress: profileLightningAddress(profile),
  };
}

function toRecipient(
  tipShare: TipShare,
  share: number,
  profiles: ProfilesByPubkey,
): TipRecipient {
  if (tipShare.type === 'nostr') {
    return nostrRecipient(tipShare.pubkey, share, profiles);
  }
  const { name, address } = tipShare;
  return { name, share, lightningAddress: address };
}

/**
 * The photo's shares when it has them, otherwise 100% to the uploader. Returns
 * null when the recorded split cannot be read: offer no payment then, because
 * any split of it would give someone another recipient's part.
 */
export function getTipRecipients(
  photo: CreditedPhoto,
  profiles: ProfilesByPubkey,
): TipRecipient[] | null {
  const { credit } = photo;
  if (credit?.kind !== 'shares') {
    return [nostrRecipient(photo.pubkey, 1, profiles)];
  }
  if (credit.incomplete) return null;
  const total = credit.shares.reduce((sum, share) => sum + share.weight, 0);
  return credit.shares.map((share) =>
    toRecipient(share, share.weight / total, profiles),
  );
}

/** The person to name under the photo. */
export function getPhotoByline(
  photo: CreditedPhoto,
  profiles: ProfilesByPubkey,
): PhotoByline {
  const { credit } = photo;
  if (credit?.kind === 'shares' && credit.photographerIsFirst) {
    const { name } = toRecipient(credit.shares[0], 1, profiles);
    return { name, isPhotographer: true };
  }
  const { name } = nostrRecipient(photo.pubkey, 1, profiles);
  return { name, isPhotographer: credit?.kind === 'uploader' };
}

/** Every pubkey whose profile is needed to name uploaders and recipients. */
export function photoProfilePubkeys(photos: CreditedPhoto[]): string[] {
  const pubkeys = photos.flatMap(({ pubkey, credit }) => {
    const shares = credit?.kind === 'shares' ? credit.shares : [];
    const recipients = shares.flatMap((share) =>
      share.type === 'nostr' ? [share.pubkey] : [],
    );
    return [pubkey, ...recipients];
  });
  return [...new Set(pubkeys.map((pubkey) => pubkey.toLowerCase()))];
}

/** Loads the newest profile of every pubkey with a single relay query. */
export async function loadProfiles(
  pubkeys: string[],
  options: {
    pool: Pick<RelayPoolManager, 'queryEvents'>;
    relays: readonly string[];
    timeoutMs: number;
  },
): Promise<ProfilesByPubkey> {
  const profiles: ProfilesByPubkey = {};
  if (pubkeys.length === 0) return profiles;

  const { pool, relays, timeoutMs } = options;
  const events = await pool.queryEvents(
    relays,
    { kinds: [NOSTR_KINDS.METADATA], authors: pubkeys },
    { timeoutMs },
  );
  for (const event of events) {
    try {
      const profile = parseProfileEvent(event);
      const known = profiles[profile.pubkey];
      if (!known || profile.createdAt > known.createdAt) {
        profiles[profile.pubkey] = profile;
      }
    } catch (error) {
      console.warn('Skipping invalid profile event:', error);
    }
  }
  return profiles;
}

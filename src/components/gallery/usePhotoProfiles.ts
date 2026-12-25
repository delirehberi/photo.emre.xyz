import { useEffect, useRef, useState } from 'react';
import { DEFAULT_RELAYS } from '@/lib/nostr/config';
import { resolveAlbumTarget } from '@/lib/nostr/identifiers';
import { getSharedRelayPool } from '@/lib/nostr/pool';
import {
  loadProfiles,
  photoProfilePubkeys,
  type ProfilesByPubkey,
} from '@/lib/nostr/tip-recipients';
import type { EventAlbum, PhotoMetadata } from '@/lib/nostr/types';

const PROFILE_TIMEOUT_MS = 3000;
const NO_PROFILES: ProfilesByPubkey = {};

interface PhotoProfilesOptions {
  /** Null until the album and its photos are loaded. */
  album: EventAlbum | null;
  photos: PhotoMetadata[];
  initialProfiles?: ProfilesByPubkey;
  /** Album identifier from the URL, for its relay hints. */
  targetId?: string;
}

/**
 * Profiles of the organizer, uploaders and share recipients. Those the server
 * did not send are queried together, once per pubkey.
 */
export function usePhotoProfiles({
  album,
  photos,
  initialProfiles = NO_PROFILES,
  targetId,
}: PhotoProfilesOptions): ProfilesByPubkey {
  const [profiles, setProfiles] = useState(initialProfiles);
  const requested = useRef(new Set(Object.keys(initialProfiles)));

  useEffect(() => {
    if (!album) return;
    const missing = photoProfilePubkeys([
      { pubkey: album.pubkey },
      ...photos,
    ]).filter((pubkey) => !requested.current.has(pubkey));
    if (missing.length === 0) return;
    missing.forEach((pubkey) => requested.current.add(pubkey));

    const hints = targetId ? (resolveAlbumTarget(targetId).relays ?? []) : [];
    loadProfiles(missing, {
      pool: getSharedRelayPool(),
      relays: [...new Set([...DEFAULT_RELAYS, ...hints])],
      timeoutMs: PROFILE_TIMEOUT_MS,
    })
      .then((loaded) => setProfiles((known) => ({ ...known, ...loaded })))
      .catch((error) => {
        // Names stay as shortened npubs.
        console.warn('Could not query photo profiles:', error);
      });
  }, [album, photos, targetId]);

  return profiles;
}

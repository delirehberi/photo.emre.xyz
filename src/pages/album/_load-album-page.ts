/**
 * Server data of an album page. Shared by the Turkish and English routes, because
 * each route has to set the cache header itself: Astro drops headers set by a
 * component, and the English route renders the Turkish page as one.
 */

import { getLocaleFromUrl } from '@/lib/i18n/context';
import type { Locale } from '@/lib/i18n/dictionary';
import { DEFAULT_RELAYS, NOSTR_KINDS } from '@/lib/nostr/config';
import {
  queryDeletionEvents,
  withoutDeletedEvents,
} from '@/lib/nostr/deletion';
import { encodeAlbumNaddr, resolveAlbumTarget } from '@/lib/nostr/identifiers';
import { partitionPhotos } from '@/lib/nostr/partition';
import {
  buildAlbumPreview,
  parsePhotoLink,
  type AlbumPreview,
  type PhotoLink,
} from '@/lib/nostr/photo-link';
import { getSharedRelayPool } from '@/lib/nostr/pool';
import { parseEventAlbum } from '@/lib/nostr/schemas/album';
import { extractPhotosFromEvent } from '@/lib/nostr/schemas/photo';
import {
  loadProfiles,
  photoProfilePubkeys,
  type ProfilesByPubkey,
} from '@/lib/nostr/tip-recipients';
import type { EventAlbum, NostrEvent, PhotoMetadata } from '@/lib/nostr/types';

const ALBUM_TIMEOUT_MS = 2500;
const PHOTO_TIMEOUT_MS = 2000;
const DETAIL_TIMEOUT_MS = 1500;

const SHARED_CACHE_CONTROL =
  'public, max-age=0, s-maxage=60, stale-while-revalidate=300';
const NO_CACHE_CONTROL = 'private, no-cache, no-store, must-revalidate';

interface AlbumData {
  album: EventAlbum | null;
  albumEvent: NostrEvent | null;
  officialPhotos: PhotoMetadata[];
  communityPhotos: PhotoMetadata[];
  profiles: ProfilesByPubkey;
}

export interface AlbumPage extends AlbumData {
  locale: Locale;
  editMode: boolean;
  photoLink: PhotoLink | null;
  canonicalUrl: string;
  /** Null until the album is loaded. */
  preview: AlbumPreview | null;
  cacheControl: string;
}

const NO_ALBUM: AlbumData = {
  album: null,
  albumEvent: null,
  officialPhotos: [],
  communityPhotos: [],
  profiles: {},
};

function parsePhotos(
  events: NostrEvent[],
  coordinate: string,
): PhotoMetadata[] {
  return events.flatMap((event) => {
    try {
      return extractPhotosFromEvent(event, coordinate);
    } catch {
      return []; // Discard invalid photo events
    }
  });
}

async function queryAlbum(id: string): Promise<AlbumData> {
  const resolved = resolveAlbumTarget(id);
  const relays = [...new Set([...DEFAULT_RELAYS, ...(resolved.relays ?? [])])];
  const pool = getSharedRelayPool();
  const albumEvent = await pool.queryOne(relays, resolved.filter, {
    timeoutMs: ALBUM_TIMEOUT_MS,
  });
  if (!albumEvent) return NO_ALBUM;
  const album = parseEventAlbum(albumEvent);

  // Fetch Kind 1063 & Kind 20 photos referencing this coordinate
  const photoEvents = await pool.queryEvents(
    relays,
    {
      kinds: [NOSTR_KINDS.PHOTO_METADATA, NOSTR_KINDS.PICTURE_EVENT],
      '#a': [album.coordinate],
    },
    { timeoutMs: PHOTO_TIMEOUT_MS },
  );
  const deletions = await queryDeletionEvents(
    photoEvents.map((event) => event.id),
    { pool, relays, timeoutMs: DETAIL_TIMEOUT_MS },
  );
  const photos = parsePhotos(
    withoutDeletedEvents(photoEvents, deletions),
    album.coordinate,
  );
  const { official, community } = partitionPhotos(photos, album.pubkey);

  // One query for the organizer, every uploader and share recipient
  const profiles = await loadProfiles(
    photoProfilePubkeys([{ pubkey: album.pubkey }, ...photos]),
    { pool, relays, timeoutMs: DETAIL_TIMEOUT_MS },
  );
  return {
    album,
    albumEvent,
    officialPhotos: official,
    communityPhotos: community,
    profiles,
  };
}

async function loadAlbum(id: string | undefined): Promise<AlbumData> {
  if (!id) return NO_ALBUM;
  try {
    return await queryAlbum(id);
  } catch (err) {
    console.warn('Relay query error during album page SSR:', err);
    return NO_ALBUM;
  }
}

/** The album's permanent URL, or the requested one while it is unknown. */
function canonicalAlbumUrl(album: EventAlbum | null, url: URL): string {
  if (!album) return url.href;
  try {
    return new URL(`/album/${encodeAlbumNaddr(album)}`, url.origin).href;
  } catch {
    return url.href; // An album that cannot be encoded keeps the current URL
  }
}

export async function loadAlbumPage(
  url: URL,
  id: string | undefined,
): Promise<AlbumPage> {
  const data = await loadAlbum(id);
  const locale = getLocaleFromUrl(url);
  const editMode = url.searchParams.get('edit') === '1';
  const photoLink = parsePhotoLink(url.searchParams);
  const canonicalUrl = canonicalAlbumUrl(data.album, url);
  const preview = data.album
    ? buildAlbumPreview({
        album: data.album,
        photos: [...data.officialPhotos, ...data.communityPhotos],
        profiles: data.profiles,
        link: photoLink,
        locale,
        albumUrl: canonicalUrl,
      })
    : null;

  // Never cache unresolved/cold relay states to prevent CDN cache poisoning,
  // nor photo links that match nothing, which anyone can make up
  const cacheControl =
    preview?.cacheable && !editMode ? SHARED_CACHE_CONTROL : NO_CACHE_CONTROL;

  return {
    ...data,
    locale,
    editMode,
    photoLink,
    canonicalUrl,
    preview,
    cacheControl,
  };
}

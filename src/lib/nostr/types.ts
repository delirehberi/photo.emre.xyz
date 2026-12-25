/**
 * Nostr Type Definitions & Domain Models
 * photo.emre.xyz
 */

import type { Event as NostrEvent, EventTemplate } from 'nostr-tools/pure';

export type { NostrEvent, EventTemplate };

/**
 * Parsed Organization Profile (NIP-01 Kind 0)
 */
export interface OrganizationProfile {
  pubkey: string;
  name: string;
  displayName: string;
  about: string;
  picture: string;
  banner?: string;
  nip05?: string;
  lud16?: string;
  lud06?: string;
  website?: string;
  createdAt: number;
}

/**
 * Parsed Event Album (NIP-52 Calendar Event Album - Kind 31922 Date-based or Kind 31923 Time-based)
 */
export interface EventAlbum {
  id: string;
  pubkey: string;
  /** Unique parameterized identifier (d tag) */
  dTag: string;
  /** Primary title of the album / event */
  title: string;
  /** Short summary / subtitle */
  summary: string;
  /** Long-form description */
  description?: string;
  /** URL to cover photo */
  coverImage?: string;
  /** Start time as Unix timestamp in seconds */
  startDate?: number;
  /** End time as Unix timestamp in seconds */
  endDate?: number;
  /** Physical or virtual location */
  location?: string;
  /** Topic / category tags (t tags) */
  tags: string[];
  /** Canonical coordinate: <kind>:<pubkey>:<dTag> */
  coordinate: string;
  /** NIP-52 event kind: 31922 (Date-Based) or 31923 (Time-Based) */
  kind?: number;
  /** Whether the event is featured in the platform curator list */
  isCurated?: boolean;
  /** Public keys of curators who included this event in their monthly lists */
  curatorPubkeys?: string[];
  createdAt: number;
}

/**
 * Parsed Calendar List (NIP-52 Kind 31924 Monthly Federated Curation)
 */
export interface CalendarList {
  id: string;
  pubkey: string;
  /** Monthly partition identifier, e.g. "events-2026-09" */
  dTag: string;
  /** Title of the calendar collection */
  title?: string;
  /** Description or curator note */
  description?: string;
  /** List of event coordinates (e.g. "31923:<pubkey>:<dTag>") */
  coordinates: string[];
  createdAt: number;
}

/**
 * Dimensions extracted from NIP-94 dim tag with aspect ratio
 */
export interface PhotoDimensions {
  width: number;
  height: number;
  /** Computed as width / height, used for zero-CLS CSS aspect-ratio */
  aspectRatio: number;
}

/**
 * Photographic technical EXIF metadata
 */
export interface PhotoExif {
  make?: string;
  model?: string;
  lens?: string;
  iso?: string | number;
  aperture?: string;
  shutterSpeed?: string;
  focalLength?: string;
  dateTimeOriginal?: string;
}

/**
 * One tip recipient. `weight` is relative: a share is weight / total weight.
 * Events published here use whole percentages that add up to 100.
 */
export type TipShare =
  | { type: 'nostr'; pubkey: string; relay: string; weight: number }
  | { type: 'lightning'; address: string; name: string; weight: number };

/**
 * Who took a photo and who receives its tips. A photo with no credit at all
 * (older events) has nothing recorded.
 */
export type PhotoCredit =
  | { kind: 'uploader' }
  | {
      kind: 'shares';
      shares: TipShare[];
      /** False for plain NIP-57 splits that do not name a photographer. */
      photographerIsFirst: boolean;
      /**
       * Part or all of the split cannot be read. The weights that are left do
       * not say what anyone's share is, so nobody may be paid from them.
       */
      incomplete?: true;
    };

/**
 * Parsed Photo Item (NIP-94 Kind 1063 File Metadata or NIP-68 Kind 20 Picture Event item)
 */
export interface PhotoMetadata {
  id: string;
  pubkey: string;
  /** Direct URL to content-addressed media (Blossom) */
  url: string;
  /** SHA-256 content hash (x tag) */
  sha256: string;
  /** MIME type (m tag, e.g. image/jpeg) */
  mimeType: string;
  /** Dimensions and computed aspect ratio */
  dimensions: PhotoDimensions;
  /** Event Album coordinate pointer (a tag): 31922:<pubkey>:<dTag> or 31923:<pubkey>:<dTag> */
  albumCoordinate: string;
  /** Optional BlurHash placeholder */
  blurhash?: string;
  /** Optional accessibility alt text */
  alt?: string;
  /** Optional caption or summary */
  summary?: string;
  /** Optional technical EXIF metadata */
  exif?: PhotoExif;
  /** Nostr event kind (1063 for NIP-94, 20 for NIP-68) */
  kind?: number;
  /** Parent event ID if unpacked from multi-photo Kind 20 event */
  eventId?: string;
  /** Index of item within multi-photo Kind 20 event */
  itemIndex?: number;
  /** Fallback mirror URLs */
  fallbackUrls?: string[];
  credit?: PhotoCredit;
  createdAt: number;
}

/**
 * Individual photo item descriptor for NIP-92 imeta tag generation
 */
export interface ImetaItem {
  url: string;
  sha256: string;
  dimensions: { width: number; height: number };
  mimeType?: string;
  blurhash?: string;
  alt?: string;
  summary?: string;
  fallbackUrls?: string[];
  exif?: PhotoExif;
}

/**
 * Parameters to create a NIP-68 Kind 20 Picture Event
 */
export interface PictureEventParams {
  items: ImetaItem[];
  albumCoordinate: string;
  title?: string;
  description?: string;
  tags?: string[];
  credit?: PhotoCredit;
}

/**
 * Partitioned photo collection for an Event Album
 */
export interface PhotoPartition {
  /** Photos authored by the event album organizer (pubkey matches album.pubkey) */
  official: PhotoMetadata[];
  /** Photos submitted by community attendees (pubkey does not match album.pubkey) */
  community: PhotoMetadata[];
}

/**
 * Filter options for querying the relay mesh
 */
export interface QueryOptions {
  /** Timeout in milliseconds before resolving available events (defaults to RELAY_TIMEOUTS.QUERY) */
  timeoutMs?: number;
  /** Validate event signatures using verifyEvent (defaults to true) */
  verifySignatures?: boolean;
  /** Route read query through the aggregated cache relay (defaults to true) */
  useCacheRelay?: boolean;
}

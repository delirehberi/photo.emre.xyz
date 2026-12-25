/**
 * NIP-09 deletion helpers for photo events
 * photo.emre.xyz
 *
 * A Kind 5 request hides a photo event only when the deletion author is the
 * same pubkey that signed the target event.
 */

import { DEFAULT_RELAYS, NOSTR_KINDS } from './config';
import { getSharedRelayPool } from './pool';
import { extractPhotosFromEvent } from './schemas/photo';
import type { EventTemplate, NostrEvent, PhotoMetadata } from './types';

export interface RelayQueryPool {
  queryEvents: (
    relays: readonly string[],
    filter: {
      ids?: string[];
      kinds?: number[];
      authors?: string[];
      '#e'?: string[];
      '#a'?: string[];
    },
    options?: { timeoutMs?: number },
  ) => Promise<NostrEvent[]>;
  queryOne?: (
    relays: readonly string[],
    filter: { ids?: string[]; kinds?: number[] },
    options?: { timeoutMs?: number },
  ) => Promise<NostrEvent | null>;
}

/**
 * Builds an unsigned Kind 5 deletion request for one or more event IDs.
 */
export function createDeletionRequestTemplate(params: {
  eventIds: readonly string[];
  kinds?: readonly number[];
  reason?: string;
}): EventTemplate {
  const eventIds = params.eventIds
    .map((id) => id.trim().toLowerCase())
    .filter((id) => /^[0-9a-f]{64}$/.test(id));

  if (eventIds.length === 0) {
    throw new Error(
      'At least one valid event ID is required for a deletion request',
    );
  }

  const tags: string[][] = eventIds.map((id) => ['e', id]);
  if (params.kinds && params.kinds.length > 0) {
    for (const kind of params.kinds) {
      tags.push(['k', String(kind)]);
    }
  }

  return {
    kind: NOSTR_KINDS.DELETION,
    created_at: Math.floor(Date.now() / 1000),
    tags,
    content: params.reason?.trim() || '',
  };
}

/**
 * Collects event IDs named by `e` tags on a Kind 5 event.
 */
export function deletionTargetIds(deletion: NostrEvent): string[] {
  if (deletion.kind !== NOSTR_KINDS.DELETION) {
    return [];
  }

  const ids: string[] = [];
  for (const tag of deletion.tags) {
    if (!Array.isArray(tag) || tag[0] !== 'e' || typeof tag[1] !== 'string') {
      continue;
    }
    const id = tag[1].trim().toLowerCase();
    if (/^[0-9a-f]{64}$/.test(id) && !ids.includes(id)) {
      ids.push(id);
    }
  }
  return ids;
}

/**
 * A deletion is valid only when it is a Kind 5 from the same author as the target.
 */
export function isValidAuthorDeletion(
  target: Pick<NostrEvent, 'id' | 'pubkey'>,
  deletion: NostrEvent,
): boolean {
  if (deletion.kind !== NOSTR_KINDS.DELETION) {
    return false;
  }
  if (deletion.pubkey.toLowerCase() !== target.pubkey.toLowerCase()) {
    return false;
  }
  return deletionTargetIds(deletion).includes(target.id.toLowerCase());
}

/**
 * Returns the set of event IDs that have a valid author deletion request.
 */
export function collectValidDeletedEventIds(
  events: readonly Pick<NostrEvent, 'id' | 'pubkey'>[],
  deletions: readonly NostrEvent[],
): Set<string> {
  const deleted = new Set<string>();
  for (const event of events) {
    if (deletions.some((deletion) => isValidAuthorDeletion(event, deletion))) {
      deleted.add(event.id.toLowerCase());
    }
  }
  return deleted;
}

/**
 * Drops events that have a valid Kind 5 deletion from their own author.
 */
export function withoutDeletedEvents(
  events: readonly NostrEvent[],
  deletions: readonly NostrEvent[],
): NostrEvent[] {
  const deleted = collectValidDeletedEventIds(events, deletions);
  return events.filter((event) => !deleted.has(event.id.toLowerCase()));
}

/**
 * Drops photos whose parent event ID is in the deleted set.
 * Photos without an event ID stay visible.
 */
export function photosWithoutDeletedEvents(
  photos: readonly PhotoMetadata[],
  deletedEventIds: ReadonlySet<string>,
): PhotoMetadata[] {
  return photos.filter((photo) => {
    if (!photo.eventId) return true;
    return !deletedEventIds.has(photo.eventId.toLowerCase());
  });
}

/**
 * True when a Kind 1063 or Kind 20 event still references the given SHA-256.
 */
export function eventReferencesHash(
  event: NostrEvent,
  sha256: string,
): boolean {
  const hash = sha256.trim().toLowerCase();
  if (!hash) return false;

  if (event.kind === NOSTR_KINDS.PHOTO_METADATA) {
    return event.tags.some(
      (tag) =>
        Array.isArray(tag) &&
        tag[0]?.toLowerCase() === 'x' &&
        tag[1]?.toLowerCase() === hash,
    );
  }

  if (event.kind === NOSTR_KINDS.PICTURE_EVENT) {
    return event.tags.some((tag) => {
      if (!Array.isArray(tag) || tag[0]?.toLowerCase() !== 'imeta') {
        return false;
      }
      return tag.some((entry) => {
        if (typeof entry !== 'string') return false;
        const spaceIdx = entry.indexOf(' ');
        if (spaceIdx === -1) return false;
        const key = entry.slice(0, spaceIdx).trim().toLowerCase();
        const value = entry
          .slice(spaceIdx + 1)
          .trim()
          .toLowerCase();
        return key === 'x' && value === hash;
      });
    });
  }

  return false;
}

/**
 * True when any remaining event by the same author still uses the hash.
 */
export function hashStillUsedByAuthor(
  events: readonly NostrEvent[],
  authorPubkey: string,
  sha256: string,
  excludeEventIds: readonly string[] = [],
): boolean {
  const author = authorPubkey.toLowerCase();
  const excluded = new Set(excludeEventIds.map((id) => id.toLowerCase()));

  return events.some((event) => {
    if (event.pubkey.toLowerCase() !== author) return false;
    if (excluded.has(event.id.toLowerCase())) return false;
    return eventReferencesHash(event, sha256);
  });
}

/**
 * Loads Kind 5 deletion requests that name any of the given event IDs.
 */
export async function queryDeletionEvents(
  eventIds: readonly string[],
  options: {
    pool?: RelayQueryPool;
    relays?: readonly string[];
    timeoutMs?: number;
  } = {},
): Promise<NostrEvent[]> {
  const ids = Array.from(
    new Set(
      eventIds
        .map((id) => id.trim().toLowerCase())
        .filter((id) => /^[0-9a-f]{64}$/.test(id)),
    ),
  );
  if (ids.length === 0) {
    return [];
  }

  const pool = options.pool ?? getSharedRelayPool();
  const relays = options.relays ?? DEFAULT_RELAYS;
  return pool.queryEvents(
    relays,
    {
      kinds: [NOSTR_KINDS.DELETION],
      '#e': ids,
    },
    { timeoutMs: options.timeoutMs ?? 3000 },
  );
}

/**
 * Extracts album photos from events after dropping those with a valid author deletion.
 */
export function extractVisiblePhotosFromEvents(
  photoEvents: readonly NostrEvent[],
  deletions: readonly NostrEvent[],
  albumCoordinate?: string,
): PhotoMetadata[] {
  const visible = withoutDeletedEvents(photoEvents, deletions);
  const photos: PhotoMetadata[] = [];
  for (const event of visible) {
    try {
      photos.push(...extractPhotosFromEvent(event, albumCoordinate));
    } catch {
      // Discard invalid photo events
    }
  }
  return photos;
}

/**
 * Queries album photo events and hides those with a valid author Kind 5.
 */
export async function queryVisibleAlbumPhotoEvents(
  albumCoordinate: string,
  options: {
    pool?: RelayQueryPool;
    relays?: readonly string[];
    photoTimeoutMs?: number;
    deletionTimeoutMs?: number;
  } = {},
): Promise<{ photoEvents: NostrEvent[]; deletions: NostrEvent[] }> {
  const pool = options.pool ?? getSharedRelayPool();
  const relays = options.relays ?? DEFAULT_RELAYS;
  const photoEvents = await pool.queryEvents(
    relays,
    {
      kinds: [NOSTR_KINDS.PHOTO_METADATA, NOSTR_KINDS.PICTURE_EVENT],
      '#a': [albumCoordinate],
    },
    { timeoutMs: options.photoTimeoutMs ?? 4000 },
  );

  const deletions = await queryDeletionEvents(
    photoEvents.map((event) => event.id),
    {
      pool,
      relays,
      timeoutMs: options.deletionTimeoutMs ?? 3000,
    },
  );

  return {
    photoEvents: withoutDeletedEvents(photoEvents, deletions),
    deletions,
  };
}

/**
 * Uploader self-service photo deletion
 * photo.emre.xyz
 *
 * Deletes one photo the signed-in user uploaded:
 * - Kind 20 batches keep the remaining photos by publishing a replacement event
 * - Kind 5 retracts the old event
 * - Blossom blobs are removed only when no other event by the same author uses them
 * - Edge cache is purged by album coordinate and photo hash when the API allows it
 */

import {
  blossomServerOriginFromUrl,
  deleteBlobFromHoldingServers,
} from '../blossom/client';
import { CURATED_BLOSSOM_SERVERS } from '../blossom/servers';
import { copyPhotoCreditTags } from './tip-shares';
import { DEFAULT_RELAYS, NOSTR_KINDS } from './config';
import {
  createDeletionRequestTemplate,
  hashStillUsedByAuthor,
  queryDeletionEvents,
  withoutDeletedEvents,
  type RelayQueryPool,
} from './deletion';
import { getSharedRelayPool } from './pool';
import {
  createPictureEventTemplate,
  extractPhotosFromEvent,
  parseImetaTag,
} from './schemas/photo';
import type { NostrSigner } from './signer/types';
import type {
  EventTemplate,
  ImetaItem,
  NostrEvent,
  PhotoMetadata,
} from './types';

export interface DeleteOwnPhotoPool extends RelayQueryPool {
  queryOne: (
    relays: readonly string[],
    filter: { ids?: string[]; kinds?: number[] },
    options?: { timeoutMs?: number },
  ) => Promise<NostrEvent | null>;
  publishEvent: (
    event: NostrEvent,
    relays?: readonly string[],
  ) => Promise<{ successfulRelays: string[]; failedRelays: string[] }>;
}

export interface DeleteOwnPhotoOptions {
  photo: PhotoMetadata;
  signer: Pick<NostrSigner, 'getPublicKey' | 'signEvent' | 'type'>;
  pool?: DeleteOwnPhotoPool;
  relays?: readonly string[];
  origin?: string;
  extraBlossomServers?: readonly string[];
}

/**
 * The delete action is available only to the signed-in uploader with a signing account.
 */
export function canUploaderDeletePhoto(
  userPubkey: string | null | undefined,
  signerType: string | null | undefined,
  photoPubkey: string,
): boolean {
  if (!userPubkey || !signerType || signerType === 'readOnly') {
    return false;
  }
  return userPubkey.toLowerCase() === photoPubkey.toLowerCase();
}

export interface DeleteOwnPhotoResult {
  deletedEventId: string;
  replacementEvent: NostrEvent | null;
  replacementPhotos: PhotoMetadata[];
  blobDeletedFrom: string[];
  blobKeptBecauseReused: boolean;
  cachePurged: boolean;
}

function pictureParamsFromEvent(
  event: NostrEvent,
  remainingItems: ImetaItem[],
  fallbackCoordinate: string,
) {
  let albumCoordinate = fallbackCoordinate;
  let title: string | undefined;
  const tags: string[] = [];

  for (const tag of event.tags) {
    if (!Array.isArray(tag) || tag.length < 2) continue;
    const name = tag[0]?.toLowerCase();
    if (name === 'a' && tag[1]) {
      albumCoordinate = tag[1];
    } else if (name === 'title' && tag[1] && !title) {
      title = tag[1];
    } else if (name === 't' && tag[1]) {
      tags.push(tag[1]);
    }
  }

  return {
    items: remainingItems,
    albumCoordinate,
    title,
    description: event.content,
    tags: tags.length > 0 ? tags : undefined,
  };
}

function remainingPictureItems(
  event: NostrEvent,
  photo: PhotoMetadata,
): ImetaItem[] {
  const remaining: ImetaItem[] = [];
  let itemIndex = 0;

  for (const tag of event.tags) {
    if (!Array.isArray(tag) || tag[0]?.toLowerCase() !== 'imeta') continue;
    try {
      const item = parseImetaTag(tag);
      const sameIndex =
        photo.itemIndex !== undefined && photo.itemIndex === itemIndex;
      const sameHash =
        photo.itemIndex === undefined &&
        item.sha256.toLowerCase() === photo.sha256.toLowerCase();
      if (!sameIndex && !sameHash) {
        remaining.push(item);
      }
      itemIndex++;
    } catch {
      // Keep malformed tags out of the replacement event
    }
  }

  return remaining;
}

function collectBlossomServers(
  photo: PhotoMetadata,
  extraServers: readonly string[] = [],
): string[] {
  const servers: string[] = [];
  const add = (value: string | null | undefined) => {
    if (!value) return;
    const origin =
      blossomServerOriginFromUrl(value) || value.replace(/\/+$/, '');
    if (origin && !servers.includes(origin)) {
      servers.push(origin);
    }
  };

  add(photo.url);
  for (const fallback of photo.fallbackUrls || []) {
    add(fallback);
  }
  for (const extra of extraServers) {
    add(extra);
  }
  for (const server of CURATED_BLOSSOM_SERVERS) {
    add(server.url);
  }
  return servers;
}

async function publishSignedEvent(
  pool: DeleteOwnPhotoPool,
  relays: readonly string[],
  signer: Pick<NostrSigner, 'signEvent'>,
  template: EventTemplate,
  failureMessage: string,
): Promise<NostrEvent> {
  const event = await signer.signEvent(template);
  const { successfulRelays } = await pool.publishEvent(event, relays);
  if (successfulRelays.length === 0) {
    throw new Error(failureMessage);
  }
  return event;
}

async function purgeAlbumPhotoCache(options: {
  signer: Pick<NostrSigner, 'signEvent'>;
  origin: string;
  coordinate: string;
  sha256: string;
}): Promise<boolean> {
  const endpoint = `${options.origin.replace(/\/+$/, '')}/api/cache/invalidate`;
  try {
    const authEvent = await options.signer.signEvent({
      kind: NOSTR_KINDS.NIP98_AUTH,
      created_at: Math.floor(Date.now() / 1000),
      tags: [
        ['u', endpoint],
        ['method', 'POST'],
      ],
      content: 'Purge album cache after photo deletion',
    });

    const response = await fetch(endpoint, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        coordinate: options.coordinate,
        hashes: [options.sha256],
        authEvent,
      }),
    });
    return response.ok;
  } catch {
    return false;
  }
}

/**
 * Deletes one photo owned by the signed-in user.
 * Throws when the signer is not the photo author or a required publish fails.
 */
export async function deleteOwnPhoto(
  options: DeleteOwnPhotoOptions,
): Promise<DeleteOwnPhotoResult> {
  const { photo, signer } = options;
  if (signer.type === 'readOnly') {
    throw new Error('A signing account is required to delete a photo');
  }

  const pubkey = (await signer.getPublicKey()).toLowerCase();
  if (pubkey !== photo.pubkey.toLowerCase()) {
    throw new Error('Only the uploader can delete this photo');
  }

  const eventId = photo.eventId || photo.id;
  if (!/^[0-9a-f]{64}$/i.test(eventId)) {
    throw new Error(
      'This photo is missing a Nostr event ID and cannot be deleted',
    );
  }

  const pool =
    options.pool ?? (getSharedRelayPool() as unknown as DeleteOwnPhotoPool);
  const relays = options.relays ?? DEFAULT_RELAYS;

  const original = await pool.queryOne(
    relays,
    { ids: [eventId] },
    { timeoutMs: 4000 },
  );
  if (!original) {
    throw new Error('The photo event could not be loaded from relays');
  }
  if (original.pubkey.toLowerCase() !== pubkey) {
    throw new Error('Only the uploader can delete this photo');
  }

  let replacementEvent: NostrEvent | null = null;
  let replacementPhotos: PhotoMetadata[] = [];

  if (original.kind === NOSTR_KINDS.PICTURE_EVENT) {
    const remainingItems = remainingPictureItems(original, photo);
    if (remainingItems.length > 0) {
      const template = createPictureEventTemplate(
        pictureParamsFromEvent(original, remainingItems, photo.albumCoordinate),
      );
      // The remaining photos keep their photographer and tip shares.
      template.tags.push(...copyPhotoCreditTags(original.tags));
      replacementEvent = await publishSignedEvent(
        pool,
        relays,
        signer,
        template,
        'The remaining photos could not be republished. The original photo was left in place.',
      );
      replacementPhotos = extractPhotosFromEvent(
        replacementEvent,
        photo.albumCoordinate,
      );
    }
  } else if (original.kind !== NOSTR_KINDS.PHOTO_METADATA) {
    throw new Error(`Unsupported photo event kind: ${original.kind}`);
  }

  await publishSignedEvent(
    pool,
    relays,
    signer,
    createDeletionRequestTemplate({
      eventIds: [original.id],
      kinds: [original.kind],
      reason: 'Uploader deleted this photo',
    }),
    'The deletion request could not be published to any relay.',
  );

  let blobKeptBecauseReused = false;
  let blobDeletedFrom: string[] = [];

  try {
    const authorEvents = await pool.queryEvents(
      relays,
      {
        kinds: [NOSTR_KINDS.PHOTO_METADATA, NOSTR_KINDS.PICTURE_EVENT],
        authors: [pubkey],
      },
      { timeoutMs: 4000 },
    );
    const deletions = await queryDeletionEvents(
      authorEvents.map((event) => event.id),
      { pool, relays, timeoutMs: 3000 },
    );
    const liveEvents = withoutDeletedEvents(authorEvents, deletions);
    const reusePool = replacementEvent
      ? [...liveEvents, replacementEvent]
      : liveEvents;

    blobKeptBecauseReused = hashStillUsedByAuthor(
      reusePool,
      pubkey,
      photo.sha256,
      [original.id],
    );

    if (!blobKeptBecauseReused) {
      const blossomResult = await deleteBlobFromHoldingServers(
        photo.sha256,
        collectBlossomServers(photo, options.extraBlossomServers),
        { signer: (template) => signer.signEvent(template) },
      );
      blobDeletedFrom = blossomResult.deletedFrom;
    }
  } catch {
    blobKeptBecauseReused = true;
  }

  let cachePurged = false;
  if (options.origin) {
    cachePurged = await purgeAlbumPhotoCache({
      signer,
      origin: options.origin,
      coordinate: photo.albumCoordinate,
      sha256: photo.sha256,
    });
  }

  return {
    deletedEventId: original.id,
    replacementEvent,
    replacementPhotos,
    blobDeletedFrom,
    blobKeptBecauseReused,
    cachePurged,
  };
}

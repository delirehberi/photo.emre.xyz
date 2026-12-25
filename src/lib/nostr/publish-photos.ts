/**
 * Shared Kind 20 (NIP-68) batch photo publisher
 * photo.emre.xyz
 *
 * New photo batches are signed once as a Kind 20 picture event. Existing
 * Kind 1063 items stay readable through extractPhotosFromEvent.
 */

import { DEFAULT_RELAYS } from './config';
import { getSharedRelayPool } from './pool';
import {
  createPictureEventTemplate,
  extractPhotosFromEvent,
} from './schemas/photo';
import type { NostrSigner } from './signer/types';
import type {
  ImetaItem,
  NostrEvent,
  PhotoCredit,
  PhotoMetadata,
} from './types';

export interface PublishPhotoBatchOptions {
  signer: Pick<NostrSigner, 'signEvent'>;
  items: ImetaItem[];
  albumCoordinate: string;
  title?: string;
  description?: string;
  tags?: string[];
  /** Applies to every photo in the batch. */
  credit?: PhotoCredit;
  relays?: readonly string[];
  pool?: {
    publishEvent: (
      event: NostrEvent,
      relays?: readonly string[],
    ) => Promise<{ successfulRelays: string[]; failedRelays: string[] }>;
  };
}

export interface PublishPhotoBatchResult {
  event: NostrEvent;
  photos: PhotoMetadata[];
  successfulRelays: string[];
  failedRelays: string[];
}

/**
 * Signs and publishes one Kind 20 event that contains every uploaded photo.
 * Callers should pass only the photos that finished uploading so a partial
 * Blossom failure can still publish the successful subset.
 */
export async function publishPhotoBatch(
  options: PublishPhotoBatchOptions,
): Promise<PublishPhotoBatchResult> {
  if (!options.items.length) {
    throw new Error(
      'At least one uploaded photo is required to publish a batch',
    );
  }

  const template = createPictureEventTemplate({
    albumCoordinate: options.albumCoordinate,
    title: options.title,
    description: options.description,
    tags: options.tags,
    items: options.items,
    credit: options.credit,
  });

  const event = await options.signer.signEvent(template);
  const pool = options.pool ?? getSharedRelayPool();
  const relays = options.relays ?? DEFAULT_RELAYS;
  const { successfulRelays, failedRelays } = await pool.publishEvent(
    event,
    relays,
  );

  if (successfulRelays.length === 0) {
    throw new Error(
      'Fotoğraf olayı hiçbir röleye yayınlanamadı. Lütfen bağlantınızı kontrol edip tekrar deneyiniz.',
    );
  }

  return {
    event,
    photos: extractPhotosFromEvent(event, options.albumCoordinate),
    successfulRelays,
    failedRelays,
  };
}

import { describe, it, expect } from 'vitest';
import { finalizeEvent } from 'nostr-tools/pure';
import { generateNostrKeypair } from '../../src/lib/nostr/keys';
import { NOSTR_KINDS } from '../../src/lib/nostr/config';
import {
  collectValidDeletedEventIds,
  createDeletionRequestTemplate,
  eventReferencesHash,
  hashStillUsedByAuthor,
  isValidAuthorDeletion,
  photosWithoutDeletedEvents,
  withoutDeletedEvents,
} from '../../src/lib/nostr/deletion';
import { createPictureEventTemplate } from '../../src/lib/nostr/schemas/photo';
import type { NostrEvent, PhotoMetadata } from '../../src/lib/nostr/types';

const HASH_A =
  'aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa';
const HASH_B =
  'bbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbb';

function sign(
  template: {
    kind: number;
    created_at: number;
    tags: string[][];
    content: string;
  },
  secretKey: Uint8Array,
): NostrEvent {
  return finalizeEvent(template, secretKey);
}

describe('NIP-09 photo deletion helpers', () => {
  it('builds a Kind 5 request with e and k tags', () => {
    const template = createDeletionRequestTemplate({
      eventIds: ['a'.repeat(64)],
      kinds: [20],
      reason: 'Uploader deleted this photo',
    });

    expect(template.kind).toBe(NOSTR_KINDS.DELETION);
    expect(template.tags).toContainEqual(['e', 'a'.repeat(64)]);
    expect(template.tags).toContainEqual(['k', '20']);
  });

  it('accepts a deletion only from the event author', () => {
    const author = generateNostrKeypair();
    const stranger = generateNostrKeypair();
    const photoEvent = sign(
      {
        kind: 20,
        created_at: 1700000000,
        tags: [['a', `31922:${author.pubkey}:album`]],
        content: '',
      },
      author.secretKey,
    );
    const validDeletion = sign(
      createDeletionRequestTemplate({ eventIds: [photoEvent.id] }),
      author.secretKey,
    );
    const forgedDeletion = sign(
      createDeletionRequestTemplate({ eventIds: [photoEvent.id] }),
      stranger.secretKey,
    );

    expect(isValidAuthorDeletion(photoEvent, validDeletion)).toBe(true);
    expect(isValidAuthorDeletion(photoEvent, forgedDeletion)).toBe(false);
    expect(withoutDeletedEvents([photoEvent], [forgedDeletion])).toHaveLength(
      1,
    );
    expect(withoutDeletedEvents([photoEvent], [validDeletion])).toHaveLength(0);
  });

  it('hides photos whose parent event was deleted by its author', () => {
    const photos: PhotoMetadata[] = [
      {
        id: 'evt:0',
        eventId: 'c'.repeat(64),
        pubkey: 'd'.repeat(64),
        url: 'https://media.example/a.jpg',
        sha256: HASH_A,
        mimeType: 'image/jpeg',
        dimensions: { width: 100, height: 100, aspectRatio: 1 },
        albumCoordinate: `31922:${'d'.repeat(64)}:album`,
        createdAt: 1,
      },
    ];

    expect(
      photosWithoutDeletedEvents(photos, new Set(['c'.repeat(64)])),
    ).toHaveLength(0);
    expect(photosWithoutDeletedEvents(photos, new Set())).toHaveLength(1);
  });

  it('detects hash reuse across Kind 20 and Kind 1063 events', () => {
    const author = generateNostrKeypair();
    const picture = sign(
      createPictureEventTemplate({
        albumCoordinate: `31922:${author.pubkey}:album`,
        items: [
          {
            url: 'https://media.example/a.jpg',
            sha256: HASH_A,
            dimensions: { width: 800, height: 600 },
          },
          {
            url: 'https://media.example/b.jpg',
            sha256: HASH_B,
            dimensions: { width: 800, height: 600 },
          },
        ],
      }),
      author.secretKey,
    );
    const other = sign(
      {
        kind: 1063,
        created_at: 1700000001,
        tags: [
          ['url', 'https://media.example/a.jpg'],
          ['x', HASH_A],
          ['m', 'image/jpeg'],
          ['dim', '800x600'],
          ['a', `31922:${author.pubkey}:album`],
        ],
        content: '',
      },
      author.secretKey,
    );

    expect(eventReferencesHash(picture, HASH_A)).toBe(true);
    expect(eventReferencesHash(picture, HASH_B)).toBe(true);
    expect(
      hashStillUsedByAuthor([picture, other], author.pubkey, HASH_A, [
        picture.id,
      ]),
    ).toBe(true);
    expect(
      hashStillUsedByAuthor([picture], author.pubkey, HASH_A, [picture.id]),
    ).toBe(false);
    expect(collectValidDeletedEventIds([picture], []).size).toBe(0);
  });
});

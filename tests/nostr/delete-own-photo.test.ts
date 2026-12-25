import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { finalizeEvent } from 'nostr-tools/pure';
import { generateNostrKeypair } from '../../src/lib/nostr/keys';
import { createPictureEventTemplate } from '../../src/lib/nostr/schemas/photo';
import { extractPhotosFromEvent } from '../../src/lib/nostr/schemas/photo';
import { deleteOwnPhoto } from '../../src/lib/nostr/delete-own-photo';
import type { NostrEvent } from '../../src/lib/nostr/types';

const HASH_A =
  'aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa';
const HASH_B =
  'bbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbb';

describe('deleteOwnPhoto', () => {
  const fetchMock = vi.fn();

  beforeEach(() => {
    fetchMock.mockReset();
    fetchMock.mockResolvedValue(new Response(null, { status: 404 }));
    vi.stubGlobal('fetch', fetchMock);
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it('republishes remaining Kind 20 photos before deleting the old event', async () => {
    const keypair = generateNostrKeypair();
    const albumCoordinate = `31922:${keypair.pubkey}:album`;
    const original = finalizeEvent(
      createPictureEventTemplate({
        albumCoordinate,
        title: 'Batch',
        credit: { kind: 'uploader' },
        items: [
          {
            url: `https://media.example/${HASH_A}`,
            sha256: HASH_A,
            dimensions: { width: 800, height: 600 },
          },
          {
            url: `https://media.example/${HASH_B}`,
            sha256: HASH_B,
            dimensions: { width: 640, height: 640 },
          },
        ],
      }),
      keypair.secretKey,
    );
    const photos = extractPhotosFromEvent(original, albumCoordinate);
    const published: NostrEvent[] = [];

    const pool = {
      queryOne: vi.fn(async () => original),
      queryEvents: vi.fn(async (_relays, filter) => {
        if (filter.kinds?.includes(5)) return [];
        if (filter.authors) return [original];
        return [original];
      }),
      publishEvent: vi.fn(async (event: NostrEvent) => {
        published.push(event);
        return {
          successfulRelays: ['wss://relay.example'],
          failedRelays: [],
        };
      }),
    };

    const result = await deleteOwnPhoto({
      photo: photos[0],
      signer: {
        type: 'privateKey',
        getPublicKey: async () => keypair.pubkey,
        signEvent: async (template) =>
          finalizeEvent(template, keypair.secretKey),
      },
      pool,
      origin: 'https://photo.example',
    });

    expect(published[0].kind).toBe(20);
    expect(published[1].kind).toBe(5);
    expect(result.replacementPhotos).toHaveLength(1);
    expect(result.replacementPhotos[0].sha256).toBe(HASH_B);
    expect(result.replacementPhotos[0].credit).toEqual({ kind: 'uploader' });
    expect(result.deletedEventId).toBe(original.id);
    expect(published[1].tags).toContainEqual(['e', original.id]);
  });

  it('refuses deletion when the signer is not the uploader', async () => {
    const owner = generateNostrKeypair();
    const stranger = generateNostrKeypair();
    const albumCoordinate = `31922:${owner.pubkey}:album`;
    const original = finalizeEvent(
      createPictureEventTemplate({
        albumCoordinate,
        items: [
          {
            url: `https://media.example/${HASH_A}`,
            sha256: HASH_A,
            dimensions: { width: 800, height: 600 },
          },
        ],
      }),
      owner.secretKey,
    );
    const [photo] = extractPhotosFromEvent(original, albumCoordinate);

    await expect(
      deleteOwnPhoto({
        photo,
        signer: {
          type: 'privateKey',
          getPublicKey: async () => stranger.pubkey,
          signEvent: async (template) =>
            finalizeEvent(template, stranger.secretKey),
        },
        pool: {
          queryOne: vi.fn(),
          queryEvents: vi.fn(),
          publishEvent: vi.fn(),
        },
      }),
    ).rejects.toThrow(/Only the uploader/);
  });

  it('keeps the blob when another event by the same author still uses the hash', async () => {
    const keypair = generateNostrKeypair();
    const albumCoordinate = `31922:${keypair.pubkey}:album`;
    const original = finalizeEvent(
      {
        kind: 1063,
        created_at: 1700000000,
        tags: [
          ['url', `https://media.example/${HASH_A}`],
          ['x', HASH_A],
          ['m', 'image/jpeg'],
          ['dim', '800x600'],
          ['a', albumCoordinate],
        ],
        content: '',
      },
      keypair.secretKey,
    );
    const reuse = finalizeEvent(
      {
        kind: 1063,
        created_at: 1700000002,
        tags: [
          ['url', `https://media.example/${HASH_A}`],
          ['x', HASH_A],
          ['m', 'image/jpeg'],
          ['dim', '800x600'],
          ['a', albumCoordinate],
        ],
        content: 'reuse',
      },
      keypair.secretKey,
    );
    const [photo] = extractPhotosFromEvent(original, albumCoordinate);

    const result = await deleteOwnPhoto({
      photo,
      signer: {
        type: 'privateKey',
        getPublicKey: async () => keypair.pubkey,
        signEvent: async (template) =>
          finalizeEvent(template, keypair.secretKey),
      },
      pool: {
        queryOne: vi.fn(async () => original),
        queryEvents: vi.fn(async (_relays, filter) => {
          if (filter.kinds?.includes(5)) return [];
          return [original, reuse];
        }),
        publishEvent: vi.fn(async () => ({
          successfulRelays: ['wss://relay.example'],
          failedRelays: [],
        })),
      },
    });

    expect(result.blobKeptBecauseReused).toBe(true);
    expect(result.blobDeletedFrom).toEqual([]);
    expect(fetchMock).not.toHaveBeenCalled();
  });
});

import { describe, it, expect, vi } from 'vitest';
import { finalizeEvent } from 'nostr-tools/pure';
import { publishPhotoBatch } from '../../src/lib/nostr/publish-photos';
import { extractPhotosFromEvent } from '../../src/lib/nostr/schemas/photo';
import { generateNostrKeypair } from '../../src/lib/nostr/keys';
import { NOSTR_KINDS } from '../../src/lib/nostr/config';
import type { NostrEvent } from '../../src/lib/nostr/types';

const TEST_SHA256_1 =
  'e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855';
const TEST_SHA256_2 =
  'ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad';

function buildSigner() {
  const keypair = generateNostrKeypair();
  const signEvent = vi.fn(async (template) =>
    finalizeEvent(template, keypair.secretKey),
  );
  return { keypair, signEvent };
}

describe('publishPhotoBatch', () => {
  it('signs one Kind 20 event for many photos', async () => {
    const { keypair, signEvent } = buildSigner();
    const albumCoordinate = `31922:${keypair.pubkey}:batch-album`;
    const publishEvent = vi.fn(async () => ({
      successfulRelays: ['wss://relay.example'],
      failedRelays: [],
    }));

    const result = await publishPhotoBatch({
      signer: { signEvent },
      albumCoordinate,
      title: 'Ten photo batch',
      credit: { kind: 'uploader' },
      pool: { publishEvent },
      items: [
        {
          url: 'https://media.emre.xyz/one.jpg',
          sha256: TEST_SHA256_1,
          dimensions: { width: 1920, height: 1080 },
          mimeType: 'image/jpeg',
        },
        {
          url: 'https://media.emre.xyz/two.jpg',
          sha256: TEST_SHA256_2,
          dimensions: { width: 1080, height: 1080 },
          mimeType: 'image/jpeg',
        },
      ],
    });

    expect(signEvent).toHaveBeenCalledTimes(1);
    expect(signEvent.mock.calls[0][0].kind).toBe(NOSTR_KINDS.PICTURE_EVENT);
    expect(publishEvent).toHaveBeenCalledTimes(1);
    expect(result.event.kind).toBe(20);
    expect(result.photos).toHaveLength(2);
    expect(result.photos.map((photo) => photo.credit)).toEqual([
      { kind: 'uploader' },
      { kind: 'uploader' },
    ]);
    expect(result.photos.every((photo) => photo.kind === 20)).toBe(true);
    expect(result.photos.map((photo) => photo.sha256)).toEqual([
      TEST_SHA256_1,
      TEST_SHA256_2,
    ]);
  });

  it('still extracts photos from existing Kind 1063 events', () => {
    const event1063: NostrEvent = {
      id: 'legacy-1063',
      pubkey:
        '32e1827635450ebb3c5a7d12c1f8e7b2b514439ac10a67eef3d9fd9c5c68e245',
      kind: 1063,
      created_at: 1700000000,
      tags: [
        ['url', 'https://media.emre.xyz/single.jpg'],
        ['x', TEST_SHA256_1],
        ['m', 'image/jpeg'],
        ['dim', '1920x1080'],
        [
          'a',
          '31922:32e1827635450ebb3c5a7d12c1f8e7b2b514439ac10a67eef3d9fd9c5c68e245:legacy-album',
        ],
      ],
      content: 'Legacy photo',
      sig: 'sig',
    };

    const photos = extractPhotosFromEvent(event1063);
    expect(photos).toHaveLength(1);
    expect(photos[0].kind).toBe(1063);
    expect(photos[0].url).toBe('https://media.emre.xyz/single.jpg');
  });

  it('throws when no relay accepts the batch event', async () => {
    const { signEvent } = buildSigner();
    await expect(
      publishPhotoBatch({
        signer: { signEvent },
        albumCoordinate:
          '31922:32e1827635450ebb3c5a7d12c1f8e7b2b514439ac10a67eef3d9fd9c5c68e245:batch-album',
        pool: {
          publishEvent: async () => ({
            successfulRelays: [],
            failedRelays: ['wss://relay.example'],
          }),
        },
        items: [
          {
            url: 'https://media.emre.xyz/one.jpg',
            sha256: TEST_SHA256_1,
            dimensions: { width: 1920, height: 1080 },
          },
        ],
      }),
    ).rejects.toThrow(/röleye yayınlanamadı/);
  });
});

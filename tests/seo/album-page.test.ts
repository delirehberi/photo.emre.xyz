import { describe, it, expect, vi } from 'vitest';
import { loadAlbumPage } from '../../src/pages/album/_load-album-page';

const relays = vi.hoisted(() => {
  const ORGANIZER =
    '32e1827635450ebb3c5a7d12c1f8e7b2b514439ac10a67eef3d9fd9c5c68e245';
  const HASH = 'a'.repeat(64);
  const event = (kind: number, id: string, tags: string[][]) => ({
    id: id.repeat(64),
    pubkey: ORGANIZER,
    created_at: 1700000000,
    kind,
    tags,
    content: '',
    sig: '',
  });
  const album = event(31922, '1', [
    ['d', 'berlin'],
    ['title', 'Berlin'],
    ['start', '2026-05-01'],
  ]);
  const photo = event(1063, '2', [
    ['url', 'https://blossom.example/photo.jpg'],
    ['x', HASH],
    ['m', 'image/jpeg'],
    ['dim', '3000x2000'],
    ['a', `31922:${ORGANIZER}:berlin`],
  ]);
  return { ORGANIZER, HASH, album, photo };
});

vi.mock('../../src/lib/nostr/pool', () => ({
  getSharedRelayPool: () => ({
    queryOne: async () => relays.album,
    queryEvents: async (_relays: string[], filter: { kinds: number[] }) =>
      filter.kinds.includes(1063) ? [relays.photo] : [],
  }),
}));

const load = (path: string) =>
  loadAlbumPage(
    new URL(path, 'https://photo.emre.xyz'),
    `31922:${relays.ORGANIZER}:berlin`,
  );

describe('album page preview and caching', () => {
  const link = `photo=${relays.HASH}&by=${relays.ORGANIZER}`;

  it('previews the linked photo and lets the link be cached', async () => {
    const page = await load(`/en/album/berlin?${link}`);

    expect(page.preview?.title).toMatch(/^Uploaded by .+ — Berlin/);
    expect(page.preview?.image).toBe('https://blossom.example/photo.jpg');
    expect(page.preview?.shareUrl).toContain(`/en/album/naddr1`);
    expect(page.preview?.shareUrl).toContain(link);
    expect(page.canonicalUrl).not.toContain('photo=');
    expect(page.cacheControl).toContain('s-maxage=60');
  });

  it('previews the album for a plain album link', async () => {
    const page = await load('/album/berlin');

    expect(page.preview?.title).toBe('Berlin — photo.emre.xyz');
    expect(page.preview?.shareUrl).toBeUndefined();
    expect(page.cacheControl).toContain('s-maxage=60');
  });

  it.each([
    ['a photo link that matches nothing', `?photo=${'d'.repeat(64)}`],
    ['the edit mode', '?edit=1'],
  ])('keeps %s out of the cache', async (_name, query) => {
    const page = await load(`/album/berlin${query}`);

    expect(page.preview?.title).toBe('Berlin — photo.emre.xyz');
    expect(page.cacheControl).toContain('no-store');
  });
});

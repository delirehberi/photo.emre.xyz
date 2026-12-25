import { describe, it, expect, beforeEach } from 'vitest';
import { EdgeCacheManager } from '../../src/lib/cache/edge-cache';
import { isCacheableQuery } from '../../src/lib/cache/photo-variants';
import { encodeAlbumNaddr } from '../../src/lib/nostr/identifiers';

const ORIGIN = 'https://photo.emre.xyz';
const PUBKEY =
  '32e1827635450ebb3c5a7d12c1f8e7b2b514439ac10a67eef3d9fd9c5c68e245';
const HASH = 'a'.repeat(64);
const PAGE = `${ORIGIN}/album/berlin`;
const ANA = `${PAGE}?photo=${HASH}&by=${PUBKEY}`;
const OLD_LINK = `${ORIGIN}/en/album/berlin?photo=${HASH}`;

describe('photo link cache entries', () => {
  let cache: EdgeCacheManager;
  const store = (url: string, body: string) =>
    cache.put(url, new Response(body));
  const read = async (url: string) => (await cache.match(url))?.text() ?? null;

  beforeEach(() => {
    cache = new EdgeCacheManager();
  });

  it('keeps one entry per photo link, apart from the album page', async () => {
    await store(PAGE, 'album');
    await store(ANA, 'ana');

    expect(await read(PAGE)).toBe('album');
    expect(await read(ANA)).toBe('ana');
    expect(await read(`${PAGE}?photo=${HASH}`)).toBeNull();
  });

  it('purges every photo link when the album is purged', async () => {
    await store(ANA, 'ana');
    await store(OLD_LINK, 'old');

    await cache.invalidateCoordinate(`31922:${PUBKEY}:berlin`, ORIGIN);

    expect(await read(ANA)).toBeNull();
    expect(await read(OLD_LINK)).toBeNull();

    await store(ANA, 'ana again');
    expect(await read(ANA)).toBe('ana again');
    expect(await read(OLD_LINK)).toBeNull();
  });

  it('purges the naddr link of a timed event', async () => {
    const naddr = encodeAlbumNaddr({
      pubkey: PUBKEY,
      dTag: 'meetup',
      kind: 31923,
    });
    const url = `${ORIGIN}/album/${naddr}?photo=${HASH}&by=${PUBKEY}`;
    await store(url, 'meetup');

    await cache.invalidateCoordinate(`31923:${PUBKEY}:meetup`, ORIGIN);

    expect(await read(url)).toBeNull();
  });

  it.each([
    ['', true],
    [`?photo=${HASH}`, true],
    [`?photo=${HASH}&by=${PUBKEY}`, true],
    [`?photo=${HASH}&by=${PUBKEY}&x=1`, false],
    [`?photo=${HASH.toUpperCase()}`, false],
    [`?photo=%61${HASH.slice(1)}`, false],
    [`?photo=${HASH}&by=nobody`, false],
    ['?edit=1', false],
    ['?generation', false],
  ])('caches the album query "%s": %s', (query, expected) => {
    expect(isCacheableQuery(new URL(`${PAGE}${query}`))).toBe(expected);
  });

  it('leaves the queries of other pages alone', () => {
    expect(isCacheableQuery(new URL(`${ORIGIN}/events?page=2`))).toBe(true);
  });
});

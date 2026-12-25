import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import {
  EdgeCacheManager,
  normalizeCacheKey,
  buildEdgeCacheHeaders,
  DEFAULT_CACHE_CONFIG,
} from '../../src/lib/cache/edge-cache';
import { encodeAlbumNaddr } from '../../src/lib/nostr/identifiers';

describe('EdgeCacheManager & Cache Helpers', () => {
  let cacheManager: EdgeCacheManager;

  beforeEach(() => {
    cacheManager = new EdgeCacheManager();
    cacheManager.clearMemory();
  });

  describe('normalizeCacheKey', () => {
    it('normalizes relative path into absolute canonical URL', () => {
      const key = normalizeCacheKey('/album/berlin-2026');
      expect(key).toBe('https://photo.emre.xyz/album/berlin-2026');
    });

    it('strips hash fragments while preserving query parameters', () => {
      const key = normalizeCacheKey(
        'https://photo.emre.xyz/album/berlin-2026?photo=abc#details',
      );
      expect(key).toBe('https://photo.emre.xyz/album/berlin-2026?photo=abc');
    });

    it('handles custom origins', () => {
      const key = normalizeCacheKey('/test', 'https://custom.media.xyz');
      expect(key).toBe('https://custom.media.xyz/test');
    });

    it('drops trailing slashes so slash variants share one key', () => {
      expect(normalizeCacheKey('/events/')).toBe(
        'https://photo.emre.xyz/events',
      );
      expect(normalizeCacheKey('/events//')).toBe(
        'https://photo.emre.xyz/events',
      );
      expect(normalizeCacheKey('/events/?page=2')).toBe(
        'https://photo.emre.xyz/events?page=2',
      );
    });

    it('keeps the root path intact', () => {
      expect(normalizeCacheKey('/')).toBe('https://photo.emre.xyz/');
      expect(normalizeCacheKey('https://photo.emre.xyz/')).toBe(
        'https://photo.emre.xyz/',
      );
    });
  });

  describe('buildEdgeCacheHeaders', () => {
    it('builds default SWR cache control headers', () => {
      const headers = buildEdgeCacheHeaders();
      const cc = headers.get('Cache-Control');
      expect(cc).toContain(`s-maxage=${DEFAULT_CACHE_CONFIG.S_MAX_AGE}`);
      expect(cc).toContain(
        `stale-while-revalidate=${DEFAULT_CACHE_CONFIG.STALE_WHILE_REVALIDATE}`,
      );
    });

    it('accepts custom TTL options', () => {
      const headers = buildEdgeCacheHeaders({
        sMaxAge: 120,
        staleWhileRevalidate: 600,
        clientMaxAge: 10,
      });
      const cc = headers.get('Cache-Control');
      expect(cc).toBe(
        'public, max-age=10, s-maxage=120, stale-while-revalidate=600',
      );
    });
  });

  describe('EdgeCacheManager Lifecycle', () => {
    it('returns null on cache miss', async () => {
      const res = await cacheManager.match('/album/non-existent');
      expect(res).toBeNull();
    });

    it('caches and retrieves successful 200 GET responses', async () => {
      const url = 'https://photo.emre.xyz/album/demo-album';
      const originalResponse = new Response(
        JSON.stringify({ title: 'Demo Album' }),
        {
          status: 200,
          headers: { 'Content-Type': 'application/json' },
        },
      );

      await cacheManager.put(url, originalResponse);

      const cached = await cacheManager.match(url);
      expect(cached).not.toBeNull();
      expect(cached?.status).toBe(200);

      const data = await cached?.json();
      expect(data).toEqual({ title: 'Demo Album' });
    });

    it('serves /events/ from the entry stored for /events', async () => {
      await cacheManager.put(
        'https://photo.emre.xyz/events',
        new Response('Events Page', { status: 200 }),
      );

      const viaSlash = await cacheManager.match(
        new Request('https://photo.emre.xyz/events/'),
      );
      expect(await viaSlash?.text()).toBe('Events Page');

      const viaString = await cacheManager.match('/events/');
      expect(viaString).not.toBeNull();
    });

    it('stores Request objects under the slashless key', async () => {
      await cacheManager.put(
        new Request('https://photo.emre.xyz/events/'),
        new Response('Events Page', { status: 200 }),
      );

      expect(
        await cacheManager.match('https://photo.emre.xyz/events'),
      ).not.toBeNull();
    });

    it('does not cache non-200 responses', async () => {
      const url = 'https://photo.emre.xyz/album/404-album';
      const errorResponse = new Response('Not Found', { status: 404 });

      await cacheManager.put(url, errorResponse);
      const cached = await cacheManager.match(url);
      expect(cached).toBeNull();
    });

    it('does not cache responses containing Set-Cookie', async () => {
      const url = 'https://photo.emre.xyz/album/cookie-album';
      const cookieResponse = new Response('OK', {
        status: 200,
        headers: { 'Set-Cookie': 'session=abc' },
      });

      await cacheManager.put(url, cookieResponse);
      const cached = await cacheManager.match(url);
      expect(cached).toBeNull();
    });

    it('does not cache responses with no-store, no-cache, or private Cache-Control', async () => {
      const urlNoStore = 'https://photo.emre.xyz/events';
      const responseNoStore = new Response('Empty Events', {
        status: 200,
        headers: {
          'Cache-Control': 'private, no-cache, no-store, must-revalidate',
        },
      });

      await cacheManager.put(urlNoStore, responseNoStore);
      const cachedNoStore = await cacheManager.match(urlNoStore);
      expect(cachedNoStore).toBeNull();

      const urlPrivate = 'https://photo.emre.xyz/admin';
      const responsePrivate = new Response('Admin', {
        status: 200,
        headers: { 'Cache-Control': 'private' },
      });

      await cacheManager.put(urlPrivate, responsePrivate);
      const cachedPrivate = await cacheManager.match(urlPrivate);
      expect(cachedPrivate).toBeNull();
    });

    it('deletes cached entries properly', async () => {
      const url = 'https://photo.emre.xyz/album/to-delete';
      const response = new Response('OK', { status: 200 });

      await cacheManager.put(url, response);
      expect(await cacheManager.match(url)).not.toBeNull();

      const deleted = await cacheManager.delete(url);
      expect(deleted).toBe(true);
      expect(await cacheManager.match(url)).toBeNull();
    });

    it('invalidates coordinate and expands corresponding URLs including listing directories', async () => {
      const coordinate =
        '31922:46f3c7bb33cc3019049b76dc89dbb96e34c247bdda68b6ad8632682793ff8a1a:berlin-summit';
      const slugUrl = 'https://photo.emre.xyz/album/berlin-summit';
      const eventsUrl = 'https://photo.emre.xyz/events';
      const homeUrl = 'https://photo.emre.xyz/';

      await cacheManager.put(
        slugUrl,
        new Response('Album Page', { status: 200 }),
      );
      await cacheManager.put(
        eventsUrl,
        new Response('Events Page', { status: 200 }),
      );
      await cacheManager.put(
        homeUrl,
        new Response('Home Page', { status: 200 }),
      );

      expect(await cacheManager.match(slugUrl)).not.toBeNull();
      expect(await cacheManager.match(eventsUrl)).not.toBeNull();
      expect(await cacheManager.match(homeUrl)).not.toBeNull();

      const purged = await cacheManager.invalidateCoordinate(coordinate);
      expect(purged).toContain(slugUrl);
      expect(purged).toContain(eventsUrl);
      expect(purged).toContain(homeUrl);
      expect(purged).toContain('https://photo.emre.xyz/en');
      expect(purged).toContain('https://photo.emre.xyz/en/events');

      expect(await cacheManager.match(slugUrl)).toBeNull();
      expect(await cacheManager.match(eventsUrl)).toBeNull();
      expect(await cacheManager.match(homeUrl)).toBeNull();
    });

    it('enforces LRU capacity limit and evicts oldest entries', async () => {
      const smallCache = new EdgeCacheManager(3);
      smallCache.clearMemory();

      await smallCache.put(
        'https://photo.emre.xyz/page-1',
        new Response('1', { status: 200 }),
      );
      await smallCache.put(
        'https://photo.emre.xyz/page-2',
        new Response('2', { status: 200 }),
      );
      await smallCache.put(
        'https://photo.emre.xyz/page-3',
        new Response('3', { status: 200 }),
      );

      expect(smallCache.getMemorySize()).toBe(3);

      // Access page-1 to promote it in LRU order
      const page1 = await smallCache.match('https://photo.emre.xyz/page-1');
      expect(page1).not.toBeNull();

      // Now insert page-4; page-2 should be evicted because page-1 was recently accessed
      await smallCache.put(
        'https://photo.emre.xyz/page-4',
        new Response('4', { status: 200 }),
      );

      expect(smallCache.getMemorySize()).toBe(3);
      expect(
        await smallCache.match('https://photo.emre.xyz/page-2'),
      ).toBeNull(); // evicted!
      expect(
        await smallCache.match('https://photo.emre.xyz/page-1'),
      ).not.toBeNull(); // retained!
      expect(
        await smallCache.match('https://photo.emre.xyz/page-3'),
      ).not.toBeNull(); // retained!
      expect(
        await smallCache.match('https://photo.emre.xyz/page-4'),
      ).not.toBeNull(); // retained!
    });
  });

  describe('album change invalidation', () => {
    const ORG_PUBKEY =
      '46f3c7bb33cc3019049b76dc89dbb96e34c247bdda68b6ad8632682793ff8a1a';
    const OTHER_PUBKEY =
      '1111111111111111111111111111111111111111111111111111111111111111';
    const DTAG = 'berlin-summit';
    const COORDINATE = `31922:${ORG_PUBKEY}:${DTAG}`;
    const ORIGIN = 'https://photo.emre.xyz';
    const PHOTO_HASH = 'a'.repeat(64);
    const OTHER_PHOTO_HASH = 'b'.repeat(64);

    const albumUrls = () => {
      const naddr = encodeAlbumNaddr({ pubkey: ORG_PUBKEY, dTag: DTAG });
      return [
        `${ORIGIN}/album/${DTAG}`,
        `${ORIGIN}/en/album/${DTAG}`,
        `${ORIGIN}/album/${COORDINATE}`,
        `${ORIGIN}/en/album/${COORDINATE}`,
        `${ORIGIN}/album/${naddr}`,
        `${ORIGIN}/en/album/${naddr}`,
      ];
    };

    const listUrls = () => [
      `${ORIGIN}/`,
      `${ORIGIN}/en`,
      `${ORIGIN}/events`,
      `${ORIGIN}/en/events`,
      `${ORIGIN}/stats`,
      `${ORIGIN}/api/stats`,
      `${ORIGIN}/sitemap.xml`,
    ];

    const orgUrls = (pubkey: string) => [
      `${ORIGIN}/org/${pubkey}`,
      `${ORIGIN}/en/org/${pubkey}`,
    ];

    afterEach(() => {
      vi.restoreAllMocks();
    });

    it('purges the album, its org page and every listing in both locales', async () => {
      const urls = [...albumUrls(), ...orgUrls(ORG_PUBKEY), ...listUrls()];
      const unrelatedUrl = `${ORIGIN}/org/${OTHER_PUBKEY}`;
      for (const url of [...urls, unrelatedUrl]) {
        await cacheManager.put(url, new Response('cached', { status: 200 }));
      }

      await cacheManager.invalidateCoordinate(COORDINATE, ORIGIN);

      for (const url of urls) {
        expect(await cacheManager.match(url), url).toBeNull();
      }
      expect(await cacheManager.match(unrelatedUrl)).not.toBeNull();
    });

    it('purges album pages for the slug form of the album', async () => {
      const slugUrl = `${ORIGIN}/en/album/${DTAG}`;
      await cacheManager.put(slugUrl, new Response('cached', { status: 200 }));

      await cacheManager.invalidateCoordinate(DTAG, ORIGIN);

      expect(await cacheManager.match(slugUrl)).toBeNull();
    });

    it('purges only the album pages rendered for the given photo hashes', async () => {
      const photoUrl = `${ORIGIN}/album/${DTAG}?photo=${PHOTO_HASH}`;
      const localizedPhotoUrl = `${ORIGIN}/en/album/${DTAG}?photo=${PHOTO_HASH}`;
      const otherPhotoUrl = `${ORIGIN}/album/${DTAG}?photo=${OTHER_PHOTO_HASH}`;
      for (const url of [photoUrl, localizedPhotoUrl, otherPhotoUrl]) {
        await cacheManager.put(url, new Response('cached', { status: 200 }));
      }

      const purged = await cacheManager.invalidatePhotos(
        COORDINATE,
        [PHOTO_HASH],
        ORIGIN,
      );

      expect(purged).toContain(photoUrl);
      expect(purged).toContain(localizedPhotoUrl);
      expect(await cacheManager.match(photoUrl)).toBeNull();
      expect(await cacheManager.match(localizedPhotoUrl)).toBeNull();
      expect(await cacheManager.match(otherPhotoUrl)).not.toBeNull();
    });

    it('hands the cache write to waitUntil and returns before it settles', async () => {
      let writeSettled = false;
      vi.spyOn(cacheManager, 'put').mockImplementation(async () => {
        await new Promise((resolve) => setTimeout(resolve, 10));
        writeSettled = true;
      });
      const waitUntil = vi.fn();

      cacheManager.putInBackground(
        `${ORIGIN}/events`,
        new Response('Events', { status: 200 }),
        {},
        { waitUntil },
      );

      expect(writeSettled).toBe(false);
      expect(waitUntil).toHaveBeenCalledTimes(1);
      await waitUntil.mock.calls[0][0];
      expect(writeSettled).toBe(true);
    });

    it('logs a failed background cache write instead of rejecting', async () => {
      const failure = new Error('cache unavailable');
      vi.spyOn(cacheManager, 'put').mockRejectedValue(failure);
      const errorSpy = vi.spyOn(console, 'error').mockImplementation(() => {});
      const waitUntil = vi.fn();

      cacheManager.putInBackground(
        `${ORIGIN}/events`,
        new Response('Events', { status: 200 }),
        {},
        { waitUntil },
      );

      await expect(waitUntil.mock.calls[0][0]).resolves.toBeUndefined();
      expect(errorSpy).toHaveBeenCalledWith(
        expect.stringContaining('background cache write failed'),
        failure,
      );
    });
  });
});

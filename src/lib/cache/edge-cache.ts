/**
 * Cloudflare Cache API & Edge Cache Management
 * photo.emre.xyz
 *
 * Implements edge caching abstraction leveraging Cloudflare's `caches.default`
 * with Stale-While-Revalidate (SWR) headers, key normalization, and instant
 * edge invalidation for zero-database Nostr relay payloads and SSR pages.
 */

import { resolveAlbumTarget, encodeAlbumNaddr } from '@/lib/nostr/identifiers';

export interface CacheOptions {
  /** Edge time-to-live in seconds (s-maxage) */
  sMaxAge?: number;
  /** Stale-while-revalidate duration in seconds */
  staleWhileRevalidate?: number;
  /** Browser/client max-age in seconds */
  clientMaxAge?: number;
}

export const DEFAULT_CACHE_CONFIG = {
  S_MAX_AGE: 60,
  STALE_WHILE_REVALIDATE: 300,
  CLIENT_MAX_AGE: 0,
} as const;

export interface CacheEntry {
  response: Response;
  expiresAt: number;
}

const TRAILING_SLASHES_PATTERN = /\/+$/;

/** Path prefixes of each served locale: Turkish is the unprefixed default. */
const LOCALE_PATH_PREFIXES = ['', '/en'] as const;

/** Listing pages that show albums, rendered in every locale. */
const LOCALIZED_LIST_PATHS = ['/', '/events'] as const;

/** Listing pages that show albums and are served from a single URL. */
const UNLOCALIZED_LIST_PATHS = [
  '/stats',
  '/api/stats',
  '/sitemap.xml',
] as const;

/** A SHA-256 photo hash as hex: 64 characters. */
export const PHOTO_HASH_PATTERN = /^[a-f0-9]{64}$/;

/** Anything that can keep a background write alive, such as the Workers `ExecutionContext`. */
export interface CacheWriteContext {
  waitUntil(promise: Promise<unknown>): void;
}

/**
 * Expands a path into one URL path per served locale.
 */
function localizedPaths(path: string): string[] {
  return LOCALE_PATH_PREFIXES.map((prefix) => `${prefix}${path}`);
}

/**
 * Normalizes a URL or path to a canonical cache key URL. Trailing slashes are
 * dropped from the path so `/events` and `/events/` share one cache entry.
 */
export function normalizeCacheKey(
  urlOrPath: string,
  origin = 'https://photo.emre.xyz',
): string {
  try {
    const parsed = new URL(urlOrPath, origin);
    parsed.hash = '';
    if (parsed.pathname.length > 1) {
      parsed.pathname =
        parsed.pathname.replace(TRAILING_SLASHES_PATTERN, '') || '/';
    }
    return parsed.toString();
  } catch {
    return `${origin.replace(/\/+$/, '')}/${urlOrPath.replace(/^\/+/, '')}`;
  }
}

/**
 * Resolves a request or URL to the canonical key used by the edge cache, so
 * requests that differ only in trailing slashes address the same entry.
 */
function toCacheKey(request: Request | string): string {
  return normalizeCacheKey(typeof request === 'string' ? request : request.url);
}

/**
 * Builds standard Cache-Control headers for edge caching with SWR.
 */
export function buildEdgeCacheHeaders(options: CacheOptions = {}): Headers {
  const sMaxAge = options.sMaxAge ?? DEFAULT_CACHE_CONFIG.S_MAX_AGE;
  const swr =
    options.staleWhileRevalidate ?? DEFAULT_CACHE_CONFIG.STALE_WHILE_REVALIDATE;
  const clientMaxAge =
    options.clientMaxAge ?? DEFAULT_CACHE_CONFIG.CLIENT_MAX_AGE;

  const headers = new Headers();
  headers.set(
    'Cache-Control',
    `public, max-age=${clientMaxAge}, s-maxage=${sMaxAge}, stale-while-revalidate=${swr}`,
  );
  return headers;
}

export class EdgeCacheManager {
  private memoryCache = new Map<string, CacheEntry>();
  public readonly maxMemoryEntries: number;

  constructor(maxMemoryEntries = 500) {
    this.maxMemoryEntries = maxMemoryEntries;
  }

  /**
   * Retrieves Cloudflare's default cache instance if available.
   */
  private getCfCache(): Cache | null {
    if (
      typeof caches !== 'undefined' &&
      (caches as unknown as { default?: Cache }).default
    ) {
      return (caches as unknown as { default: Cache }).default;
    }
    return null;
  }

  /**
   * Matches a request against the edge cache.
   */
  public async match(request: Request | string): Promise<Response | null> {
    const key = toCacheKey(request);
    const cfCache = this.getCfCache();

    if (cfCache) {
      try {
        const cached = await cfCache.match(key);
        if (cached) {
          return cached;
        }
      } catch (err) {
        console.warn(
          'EdgeCacheManager: Error reading from Cloudflare Cache API:',
          err,
        );
      }
    }

    // Fallback: In-memory cache for development/test runtimes
    const memoryEntry = this.memoryCache.get(key);
    if (memoryEntry) {
      if (Date.now() < memoryEntry.expiresAt) {
        // Promote accessed key to most recent in LRU order
        this.memoryCache.delete(key);
        this.memoryCache.set(key, memoryEntry);
        return memoryEntry.response.clone();
      }
      this.memoryCache.delete(key);
    }

    return null;
  }

  /**
   * Caches a response in the edge cache.
   */
  public async put(
    request: Request | string,
    response: Response,
    options: CacheOptions = {},
  ): Promise<void> {
    if (response.status !== 200) {
      return;
    }
    if (typeof request !== 'string' && request.method !== 'GET') {
      return;
    }
    if (response.headers.has('Set-Cookie')) {
      return;
    }

    // Never cache responses marked private, no-store, or no-cache
    const existingCacheControl = response.headers.get('Cache-Control');
    if (
      existingCacheControl &&
      (existingCacheControl.includes('no-store') ||
        existingCacheControl.includes('no-cache') ||
        existingCacheControl.includes('private'))
    ) {
      return;
    }

    const sMaxAge = options.sMaxAge ?? DEFAULT_CACHE_CONFIG.S_MAX_AGE;
    const swr =
      options.staleWhileRevalidate ??
      DEFAULT_CACHE_CONFIG.STALE_WHILE_REVALIDATE;
    const clientMaxAge =
      options.clientMaxAge ?? DEFAULT_CACHE_CONFIG.CLIENT_MAX_AGE;

    const headers = new Headers(response.headers);
    if (!headers.has('Cache-Control')) {
      headers.set(
        'Cache-Control',
        `public, max-age=${clientMaxAge}, s-maxage=${sMaxAge}, stale-while-revalidate=${swr}`,
      );
    }

    const cacheableResponse = new Response(response.clone().body, {
      status: response.status,
      statusText: response.statusText,
      headers,
    });

    const key = toCacheKey(request);
    const cfCache = this.getCfCache();

    if (cfCache) {
      try {
        await cfCache.put(key, cacheableResponse.clone());
      } catch (err) {
        console.warn(
          'EdgeCacheManager: Error writing to Cloudflare Cache API:',
          err,
        );
      }
    }

    // LRU eviction: if at capacity and key doesn't exist, remove oldest (first) entry
    if (
      !this.memoryCache.has(key) &&
      this.memoryCache.size >= this.maxMemoryEntries
    ) {
      const oldestKey = this.memoryCache.keys().next().value;
      if (oldestKey !== undefined) {
        this.memoryCache.delete(oldestKey);
      }
    }

    // Insert or update position
    this.memoryCache.delete(key);
    this.memoryCache.set(key, {
      response: cacheableResponse.clone(),
      expiresAt: Date.now() + (sMaxAge + swr) * 1000,
    });
  }

  /**
   * Returns current count of entries in in-memory fallback cache.
   */
  public getMemorySize(): number {
    return this.memoryCache.size;
  }

  /**
   * Deletes a cached entry from the edge cache.
   */
  public async delete(requestOrUrl: Request | string): Promise<boolean> {
    const key = toCacheKey(requestOrUrl);
    let deleted = false;

    const cfCache = this.getCfCache();
    if (cfCache) {
      try {
        deleted = await cfCache.delete(key);
      } catch (err) {
        console.warn(
          'EdgeCacheManager: Error deleting from Cloudflare Cache API:',
          err,
        );
      }
    }

    if (this.memoryCache.delete(key)) {
      deleted = true;
    }

    return deleted;
  }

  /**
   * Returns every album identifier form the site serves for a coordinate or
   * slug: the raw input, the bare d-tag and the naddr encoding when resolvable.
   */
  private albumIdentifiers(coordinateOrSlug: string): {
    identifiers: string[];
    pubkey?: string;
  } {
    const identifiers = new Set<string>([coordinateOrSlug]);

    if (coordinateOrSlug.includes(':')) {
      const parts = coordinateOrSlug.split(':');
      const dTag = parts[parts.length - 1];
      if (dTag) {
        identifiers.add(dTag);
      }
    }

    let pubkey: string | undefined;
    try {
      const resolved = resolveAlbumTarget(coordinateOrSlug);
      pubkey = resolved.pubkey;
      if (resolved.pubkey && resolved.dTag) {
        identifiers.add(
          encodeAlbumNaddr({ pubkey: resolved.pubkey, dTag: resolved.dTag }),
        );
      }
      if (resolved.dTag) {
        identifiers.add(resolved.dTag);
      }
    } catch {
      // An input that does not resolve has no naddr or d-tag form to purge
    }

    return { identifiers: [...identifiers], pubkey };
  }

  /**
   * Album detail page paths for a coordinate or slug, in every locale the site serves.
   */
  private albumPaths(coordinateOrSlug: string): string[] {
    const { identifiers } = this.albumIdentifiers(coordinateOrSlug);
    return identifiers.flatMap((identifier) =>
      localizedPaths(`/album/${identifier}`),
    );
  }

  /**
   * Invalidates all edge cache entries associated with an album coordinate or slug:
   * the album detail pages, the author's org page and the listing views that
   * include the album.
   */
  public async invalidateCoordinate(
    coordinateOrSlug: string,
    origin = 'https://photo.emre.xyz',
  ): Promise<string[]> {
    const { pubkey } = this.albumIdentifiers(coordinateOrSlug);
    const pathsToPurge = [
      ...this.albumPaths(coordinateOrSlug),
      ...(pubkey ? localizedPaths(`/org/${pubkey}`) : []),
      ...LOCALIZED_LIST_PATHS.flatMap(localizedPaths),
      ...UNLOCALIZED_LIST_PATHS,
    ];

    return this.deletePaths(pathsToPurge, origin);
  }

  /**
   * Invalidates the album detail pages rendered for specific photos, which are
   * addressed by a `?photo=<sha256>` query on the album URL.
   */
  public async invalidatePhotos(
    coordinateOrSlug: string,
    photoHashes: readonly string[],
    origin = 'https://photo.emre.xyz',
  ): Promise<string[]> {
    const pathsToPurge = this.albumPaths(coordinateOrSlug).flatMap((path) =>
      photoHashes.map((hash) => `${path}?photo=${hash}`),
    );

    return this.deletePaths(pathsToPurge, origin);
  }

  /**
   * Writes a response to the edge cache without making the caller wait for it.
   * The write is registered with the runtime's `waitUntil` when available, so the
   * platform keeps the worker alive until it settles. Failed writes are logged.
   */
  public putInBackground(
    request: Request | string,
    response: Response,
    options: CacheOptions = {},
    executionContext?: CacheWriteContext,
  ): void {
    const key = toCacheKey(request);
    const write = this.put(request, response, options).catch((err: unknown) => {
      console.error(
        `EdgeCacheManager: background cache write failed for ${key}:`,
        err,
      );
    });
    executionContext?.waitUntil(write);
  }

  private async deletePaths(
    paths: string[],
    origin: string,
  ): Promise<string[]> {
    const purgedUrls: string[] = [];
    for (const path of paths) {
      const fullUrl = normalizeCacheKey(path, origin);
      await this.delete(fullUrl);
      purgedUrls.push(fullUrl);
    }
    return purgedUrls;
  }

  /**
   * Clears the in-memory fallback cache (primarily for tests).
   */
  public clearMemory(): void {
    this.memoryCache.clear();
  }
}

/**
 * Singleton edge cache manager instance.
 */
let sharedEdgeCache: EdgeCacheManager | null = null;

export function getSharedEdgeCache(): EdgeCacheManager {
  if (!sharedEdgeCache) {
    sharedEdgeCache = new EdgeCacheManager();
  }
  return sharedEdgeCache;
}

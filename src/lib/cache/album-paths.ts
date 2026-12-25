/** The URL paths under which an album is served, for purging the edge cache. */

import { resolveAlbumTarget, encodeAlbumNaddr } from '@/lib/nostr/identifiers';

/** Path prefixes of each served locale: Turkish is the unprefixed default. */
const LOCALE_PATH_PREFIXES = ['', '/en'] as const;

/**
 * Expands a path into one URL path per served locale.
 */
export function localizedPaths(path: string): string[] {
  return LOCALE_PATH_PREFIXES.map((prefix) => `${prefix}${path}`);
}

/**
 * Returns every album identifier form the site serves for a coordinate or
 * slug: the raw input, the bare d-tag and the naddr encoding when resolvable.
 */
export function albumIdentifiers(coordinateOrSlug: string): {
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
      // The kind is part of the naddr: without it a timed event (31923) would
      // purge a different URL from the one its page is served under
      identifiers.add(
        encodeAlbumNaddr({
          pubkey: resolved.pubkey,
          dTag: resolved.dTag,
          kind: resolved.filter.kinds?.[0],
        }),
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
export function albumPaths(coordinateOrSlug: string): string[] {
  const { identifiers } = albumIdentifiers(coordinateOrSlug);
  return identifiers.flatMap((identifier) =>
    localizedPaths(`/album/${identifier}`),
  );
}

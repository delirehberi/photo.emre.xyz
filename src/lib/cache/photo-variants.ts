/**
 * Edge cache entries of photo links (`/album/<id>?photo=...`).
 *
 * The Cache API deletes only exact URLs and cannot list an album's photo links.
 * So each one is stamped with the generation of its album page, and purging that
 * page drops the generation: every stamped entry then counts as missing.
 */

import { parsePhotoLink, photoLinkSearch } from '@/lib/nostr/photo-link';

export const GENERATION_HEADER = 'X-Album-Generation';

/** Longer than any page entry lives, so a purge is what ends a generation. */
export const GENERATION_TTL_SECONDS = 86_400;

const ALBUM_PATH_PATTERN = /^\/(en\/)?album\//;
const GENERATION_QUERY = '?generation';

function generationUrl(url: URL): string {
  return `${url.origin}${url.pathname}${GENERATION_QUERY}`;
}

/** Where the generation of this photo link is kept; null for other pages. */
export function generationKeyOfVariant(key: string): string | null {
  const url = new URL(key);
  const isVariant =
    ALBUM_PATH_PATTERN.test(url.pathname) && url.searchParams.has('photo');
  return isVariant ? generationUrl(url) : null;
}

/** The generation to drop when this page is purged; null unless an album page. */
export function generationKeyOfAlbumPage(key: string): string | null {
  const url = new URL(key);
  const isAlbumPage =
    ALBUM_PATH_PATTERN.test(url.pathname) && url.search === '';
  return isAlbumPage ? generationUrl(url) : null;
}

/**
 * False for an album URL with a query other than a photo link in the form the
 * app writes: anyone can make such URLs up and fill the cache with them.
 */
export function isCacheableQuery(url: URL): boolean {
  if (!ALBUM_PATH_PATTERN.test(url.pathname) || url.search === '') return true;
  const link = parsePhotoLink(url.searchParams);
  return link !== null && url.search === photoLinkSearch(link);
}

/**
 * Older event albums window: GET /events/older?before=events-YYYY-MM
 * photo.emre.xyz
 *
 * Returns the calendar-list window preceding the `before` month as JSON.
 * Each window is a pure function of its cursor, so successful pages are edge
 * cacheable. Empty windows are not cached, mirroring the events page.
 */

import type { APIRoute } from 'astro';
import { fetchOlderEventAlbums } from '@/lib/nostr/events-data';
import { buildEdgeCacheHeaders } from '@/lib/cache/edge-cache';

export const prerender = false;

const BEFORE_PARAM = 'before';
const JSON_CONTENT_TYPE = 'application/json; charset=utf-8';
const OLDER_PAGE_CACHE = { sMaxAge: 300, staleWhileRevalidate: 900 } as const;
const NO_CACHE_HEADER = 'private, no-cache, no-store, must-revalidate';

export const GET: APIRoute = async ({ url }) => {
  const page = await fetchOlderEventAlbums(
    url.searchParams.get(BEFORE_PARAM) ?? '',
  );

  if (!page) {
    return new Response(JSON.stringify({ error: 'Invalid before cursor' }), {
      status: 400,
      headers: { 'Content-Type': JSON_CONTENT_TYPE },
    });
  }

  const headers = buildEdgeCacheHeaders(OLDER_PAGE_CACHE);
  headers.set('Content-Type', JSON_CONTENT_TYPE);
  if (page.albums.length === 0) {
    headers.set('Cache-Control', NO_CACHE_HEADER);
  }

  return new Response(JSON.stringify(page), { status: 200, headers });
};

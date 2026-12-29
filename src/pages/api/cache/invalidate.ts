/**
 * Edge Cache Invalidation Endpoint
 * photo.emre.xyz
 *
 * Route: POST /api/cache/invalidate
 * Instantly invalidates Cloudflare Edge cache entries for albums, paths,
 * and media download routes upon publishing new Nostr events.
 *
 * Request contract (client callers are built against this):
 *
 * Authentication (every request, always checked first):
 *   A signed NIP-98 event (kind 27235) carried either as the `authEvent`
 *   body field or as an `Authorization: Nostr <base64 event>` header.
 *   Missing, malformed, badly signed or stale (outside the clock drift
 *   window) events are rejected with 401.
 *
 * Body (JSON object):
 *   coordinate?: string  "31922:<pubkey>:<dTag>". Purges the album's pages and
 *                        the shared listing pages derived from it.
 *   slug?: string        Bare album identifier. Admin only.
 *   paths?: string[]     Explicit paths such as "/album/<id>". Admin only.
 *   hashes?: string[]    SHA-256 photo hashes (64 hex characters). Purges the album
 *                        pages rendered for those photos. Requires coordinate or slug.
 *   authEvent?: object   The signed NIP-98 event, when not sent as a header.
 *
 * Authorization (checked after authentication):
 *   - Admin: may purge by any coordinate, slug or path.
 *   - Any other valid signer: may purge only a coordinate whose pubkey is the
 *     signer's own. Raw `paths` and `slug` are refused, because the purge set
 *     for a non-admin is derived on the server from that coordinate alone.
 *   - A valid signer without permission receives 403.
 *
 * Replay protection (checked last, once the request is authorized): an event ID
 * is accepted once. A second use inside the time window is rejected with 401.
 * When the replay store is unavailable the request is refused with 503.
 *
 * Responses: 200 success, 400 malformed body, 401 authentication failure or
 * replayed event, 403 authenticated but not permitted, 503 replay store down.
 */

import type { APIRoute } from 'astro';
import { verifyEvent } from 'nostr-tools/pure';
import { isAdmin } from '../../../lib/nostr/admin';
import { ADMIN_CHALLENGE_TIMEOUT_SECONDS } from '../../../lib/nostr/config';
import {
  getSharedEdgeCache,
  normalizeCacheKey,
  PHOTO_HASH_PATTERN,
} from '../../../lib/cache/edge-cache';
import type { NostrEvent } from '../../../lib/nostr/types';
import {
  claimEventId,
  getReplayDatabase,
  ReplayStoreUnavailableError,
} from '../../../lib/security/replay-store';

export const prerender = false;

interface InvalidatePayload {
  coordinate?: string;
  slug?: string;
  paths?: string[];
  hashes?: string[];
  authEvent?: NostrEvent;
}

const COORDINATE_SEPARATOR = ':';

/**
 * Extracts authorization event from Authorization header or payload.
 */
function extractAuthEvent(
  authHeader: string | null,
  payloadEvent?: NostrEvent,
): NostrEvent | null {
  if (payloadEvent && typeof payloadEvent === 'object') {
    return payloadEvent;
  }

  if (authHeader && authHeader.startsWith('Nostr ')) {
    try {
      const base64 = authHeader.slice(6).trim();
      const decoded = atob(base64);
      return JSON.parse(decoded) as NostrEvent;
    } catch {
      return null;
    }
  }

  return null;
}

function isProvided(value: unknown): boolean {
  return value !== undefined && value !== null;
}

/**
 * Returns the pubkey segment of a `<kind>:<pubkey>:<dTag>` coordinate, or null
 * when the coordinate has no pubkey and dTag segment. The dTag may itself
 * contain colons, so only the first two separators are used.
 */
function coordinatePubkeyAndDTag(
  coordinate: string,
): { pubkey: string; dTag: string } | null {
  const kindEnd = coordinate.indexOf(COORDINATE_SEPARATOR);
  if (kindEnd === -1) return null;
  const pubkeyEnd = coordinate.indexOf(COORDINATE_SEPARATOR, kindEnd + 1);
  if (pubkeyEnd === -1) return null;
  const pubkey = coordinate.slice(kindEnd + 1, pubkeyEnd).toLowerCase();
  const dTag = coordinate.slice(pubkeyEnd + 1);
  if (!pubkey || !dTag) return null;
  return { pubkey, dTag };
}

function jsonResponse(
  payload: Record<string, unknown>,
  status: number,
): Response {
  return new Response(JSON.stringify(payload), {
    status,
    headers: { 'Content-Type': 'application/json' },
  });
}

export const POST: APIRoute = async ({ request, locals }) => {
  let body: InvalidatePayload;
  try {
    body = await request.json();
  } catch {
    return jsonResponse({ error: 'Invalid JSON request body' }, 400);
  }

  if (typeof body !== 'object' || body === null || Array.isArray(body)) {
    return jsonResponse({ error: 'Request body must be a JSON object' }, 400);
  }

  const authHeader = request.headers.get('Authorization');
  const authEvent = extractAuthEvent(authHeader, body.authEvent);

  // 1. Authentication: a missing, malformed, unsigned or stale event is 401.
  if (!authEvent) {
    return jsonResponse(
      {
        error:
          'Missing authorization: signed Nostr event or NIP-98 header required',
      },
      401,
    );
  }

  // 2. Cryptographic signature check
  const cleanEvent: NostrEvent = {
    id: authEvent.id,
    pubkey: authEvent.pubkey,
    created_at: authEvent.created_at,
    kind: authEvent.kind,
    tags: authEvent.tags,
    content: authEvent.content,
    sig: authEvent.sig,
  };

  try {
    if (!verifyEvent(cleanEvent)) {
      return jsonResponse(
        { error: 'Invalid cryptographic signature on auth event' },
        401,
      );
    }
  } catch {
    return jsonResponse(
      { error: 'Cryptographic signature verification failed' },
      401,
    );
  }

  // 3. Prevent replay attacks via clock drift check
  const now = Math.floor(Date.now() / 1000);
  if (Math.abs(now - authEvent.created_at) > ADMIN_CHALLENGE_TIMEOUT_SECONDS) {
    return jsonResponse(
      {
        error: 'Authorization event expired or timestamp out of drift window',
      },
      401,
    );
  }

  // 4. Request shape: reject values the purge logic cannot interpret.
  if (isProvided(body.coordinate) && typeof body.coordinate !== 'string') {
    return jsonResponse({ error: 'coordinate must be a string' }, 400);
  }
  if (isProvided(body.slug) && typeof body.slug !== 'string') {
    return jsonResponse({ error: 'slug must be a string' }, 400);
  }
  if (
    isProvided(body.paths) &&
    (!Array.isArray(body.paths) ||
      !body.paths.every((path) => typeof path === 'string'))
  ) {
    return jsonResponse({ error: 'paths must be an array of strings' }, 400);
  }
  if (
    isProvided(body.hashes) &&
    (!Array.isArray(body.hashes) ||
      !body.hashes.every(
        (hash) => typeof hash === 'string' && PHOTO_HASH_PATTERN.test(hash),
      ))
  ) {
    return jsonResponse(
      { error: 'hashes must be an array of SHA-256 hex strings' },
      400,
    );
  }
  if (
    Array.isArray(body.hashes) &&
    body.hashes.length > 0 &&
    !body.coordinate &&
    !body.slug
  ) {
    return jsonResponse(
      { error: 'hashes require a coordinate or slug of the album' },
      400,
    );
  }

  // 5. Authorization: admin may purge anything; other signers only their own album.
  const callerIsAdmin = isAdmin(authEvent.pubkey);
  if (!callerIsAdmin) {
    if (isProvided(body.slug) || isProvided(body.paths)) {
      return jsonResponse(
        {
          error:
            'Forbidden: only admins may purge by slug or explicit paths; send the coordinate of your own album',
        },
        403,
      );
    }

    const owned = body.coordinate
      ? coordinatePubkeyAndDTag(body.coordinate)
      : null;
    if (!owned || owned.pubkey !== authEvent.pubkey.toLowerCase()) {
      return jsonResponse(
        {
          error:
            'Forbidden: You can only invalidate albums created by your pubkey',
        },
        403,
      );
    }
  }

  // 6. Replay protection: record the event ID before purging, so a second
  // use of the same event is refused. Fails closed when the store is down.
  try {
    const claim = await claimEventId(
      getReplayDatabase(locals),
      cleanEvent.id,
      authEvent.created_at + ADMIN_CHALLENGE_TIMEOUT_SECONDS,
      now,
    );
    if (claim === 'replayed') {
      return jsonResponse({ error: 'Authorization event already used' }, 401);
    }
  } catch (error) {
    if (!(error instanceof ReplayStoreUnavailableError)) throw error;
    console.error('Cache purge refused: replay store unavailable', error);
    return new Response(
      JSON.stringify({
        error: 'Replay protection unavailable, try again later',
      }),
      {
        status: 503,
        headers: { 'Content-Type': 'application/json', 'Retry-After': '30' },
      },
    );
  }

  // 7. Execute edge cache invalidation
  const edgeCache = getSharedEdgeCache();
  const purged: string[] = [];
  const origin = new URL(request.url).origin;

  // Invalidate coordinate or slug
  const targetCoordinate = body.coordinate || body.slug;
  if (targetCoordinate) {
    const coordPurged = await edgeCache.invalidateCoordinate(
      targetCoordinate,
      origin,
    );
    purged.push(...coordPurged);

    if (Array.isArray(body.hashes) && body.hashes.length > 0) {
      const photoHashes = body.hashes.map((hash) => hash.toLowerCase());
      const photoPurged = await edgeCache.invalidatePhotos(
        targetCoordinate,
        photoHashes,
        origin,
      );
      purged.push(...photoPurged);
    }
  }

  // Invalidate specific paths (admin only, enforced above)
  if (Array.isArray(body.paths)) {
    for (const path of body.paths) {
      const fullUrl = normalizeCacheKey(path, origin);
      await edgeCache.delete(fullUrl);
      purged.push(fullUrl);
    }
  }

  return new Response(
    JSON.stringify({
      success: true,
      purgedCount: purged.length,
      purged,
    }),
    {
      status: 200,
      headers: {
        'Content-Type': 'application/json',
        'Cache-Control': 'no-store',
      },
    },
  );
};

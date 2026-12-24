/**
 * Edge Cache Invalidation Client
 * photo.emre.xyz
 *
 * Browser-side counterpart of POST /api/cache/invalidate. Every request needs a
 * signed NIP-98 event (kind 27235) carried in the `authEvent` body field; this
 * module owns that signing so admin screens do not each reimplement it.
 */

import type { EventTemplate, NostrEvent } from '@/lib/nostr/types';
import { NOSTR_KINDS } from '@/lib/nostr/config';
import type { NostrSigner } from '@/lib/nostr/signer/types';

export const CACHE_INVALIDATE_PATH = '/api/cache/invalidate';

/**
 * Listing pages that show the album index. The Cache API can only delete known
 * URLs, so these are the pages purged alongside a coordinate or on demand.
 */
export const LISTING_PAGE_PATHS: readonly string[] = [
  '/',
  '/en',
  '/events',
  '/en/events',
];

export interface CacheInvalidationBody {
  coordinate?: string;
  paths?: readonly string[];
}

export interface CacheInvalidationResult {
  success: boolean;
  purgedCount: number;
  purged: string[];
}

export interface InvalidateEdgeCacheOptions {
  signer: NostrSigner | null;
  origin: string;
  /** Human-readable content of the signed auth event, for audit logs. */
  purpose: string;
  body: CacheInvalidationBody;
}

export class CacheInvalidationError extends Error {
  constructor(message: string, options?: { cause?: unknown }) {
    super(message, options);
    this.name = 'CacheInvalidationError';
  }
}

function errorMessage(err: unknown): string {
  return err instanceof Error ? err.message : String(err);
}

function buildAuthTemplate(endpoint: string, purpose: string): EventTemplate {
  return {
    kind: NOSTR_KINDS.NIP98_AUTH,
    created_at: Math.floor(Date.now() / 1000),
    tags: [
      ['u', endpoint],
      ['method', 'POST'],
    ],
    content: purpose,
  };
}

async function signInvalidationAuth(
  options: InvalidateEdgeCacheOptions,
  endpoint: string,
): Promise<NostrEvent> {
  const { signer, purpose } = options;
  if (!signer || signer.type === 'readOnly') {
    throw new CacheInvalidationError(
      'Cache invalidation requires a signing account',
    );
  }
  try {
    return await signer.signEvent(buildAuthTemplate(endpoint, purpose));
  } catch (err: unknown) {
    throw new CacheInvalidationError(
      `Could not sign the cache invalidation request: ${errorMessage(err)}`,
      { cause: err },
    );
  }
}

async function readJsonBody(response: Response): Promise<unknown> {
  const text = await response.text();
  if (text.length === 0) {
    return null;
  }
  try {
    return JSON.parse(text) as unknown;
  } catch (err: unknown) {
    throw new CacheInvalidationError(
      `Cache endpoint returned invalid JSON (HTTP ${response.status}): ${errorMessage(err)}`,
      { cause: err },
    );
  }
}

function serverErrorMessage(payload: unknown): string {
  if (
    typeof payload === 'object' &&
    payload !== null &&
    'error' in payload &&
    typeof payload.error === 'string'
  ) {
    return payload.error;
  }
  return 'no error details returned';
}

function isCacheInvalidationResult(
  payload: unknown,
): payload is CacheInvalidationResult {
  return (
    typeof payload === 'object' &&
    payload !== null &&
    'purgedCount' in payload &&
    typeof payload.purgedCount === 'number'
  );
}

async function postInvalidation(
  endpoint: string,
  body: unknown,
): Promise<CacheInvalidationResult> {
  let response: Response;
  try {
    response = await fetch(endpoint, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
    });
  } catch (err: unknown) {
    throw new CacheInvalidationError(
      `Cache invalidation request failed: ${errorMessage(err)}`,
      { cause: err },
    );
  }

  const payload = await readJsonBody(response);
  if (!response.ok) {
    throw new CacheInvalidationError(
      `Cache invalidation failed (HTTP ${response.status}): ${serverErrorMessage(payload)}`,
    );
  }
  if (!isCacheInvalidationResult(payload)) {
    throw new CacheInvalidationError(
      'Cache endpoint returned an unexpected response',
    );
  }
  return payload;
}

/**
 * Signs and sends a cache invalidation request. Resolves with the purged URLs
 * when the endpoint accepts it; rejects with a CacheInvalidationError otherwise.
 */
export async function invalidateEdgeCache(
  options: InvalidateEdgeCacheOptions,
): Promise<CacheInvalidationResult> {
  const endpoint = `${options.origin}${CACHE_INVALIDATE_PATH}`;
  const authEvent = await signInvalidationAuth(options, endpoint);
  return postInvalidation(endpoint, { ...options.body, authEvent });
}

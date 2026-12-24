import { describe, it, expect, vi, afterEach } from 'vitest';
import { finalizeEvent, verifyEvent } from 'nostr-tools/pure';
import {
  CacheInvalidationError,
  LISTING_PAGE_PATHS,
  invalidateEdgeCache,
} from '../../src/lib/cache/invalidate-client';
import { generateNostrKeypair } from '../../src/lib/nostr/keys';
import { NOSTR_KINDS } from '../../src/lib/nostr/config';
import type { NostrSigner } from '../../src/lib/nostr/signer/types';

const ORIGIN = 'https://photo.emre.xyz';
const ENDPOINT = `${ORIGIN}/api/cache/invalidate`;

function buildSigner(): NostrSigner {
  const keypair = generateNostrKeypair();
  return {
    type: 'privateKey',
    getPublicKey: async () => keypair.pubkey,
    signEvent: async (template) => finalizeEvent(template, keypair.secretKey),
  };
}

function jsonResponse(payload: unknown, status: number): Response {
  return new Response(JSON.stringify(payload), {
    status,
    headers: { 'Content-Type': 'application/json' },
  });
}

function readSentBody(fetchMock: ReturnType<typeof vi.fn>): unknown {
  const [, init] = fetchMock.mock.calls[0] as [string, RequestInit];
  return JSON.parse(String(init.body));
}

afterEach(() => {
  vi.unstubAllGlobals();
});

describe('invalidateEdgeCache', () => {
  it('sends a verifiable NIP-98 event alongside the purge body', async () => {
    const fetchMock = vi.fn().mockResolvedValue(
      jsonResponse(
        {
          success: true,
          purgedCount: LISTING_PAGE_PATHS.length,
          purged: [],
        },
        200,
      ),
    );
    vi.stubGlobal('fetch', fetchMock);

    const result = await invalidateEdgeCache({
      signer: buildSigner(),
      origin: ORIGIN,
      purpose: 'Purge listing pages',
      body: { paths: LISTING_PAGE_PATHS },
    });

    expect(fetchMock).toHaveBeenCalledTimes(1);
    const [url, init] = fetchMock.mock.calls[0] as [string, RequestInit];
    expect(url).toBe(ENDPOINT);
    expect(init.method).toBe('POST');

    const sent = readSentBody(fetchMock) as {
      paths: string[];
      authEvent: {
        kind: number;
        tags: string[][];
        content: string;
        pubkey: string;
        id: string;
        sig: string;
        created_at: number;
      };
    };
    expect(sent.paths).toEqual(LISTING_PAGE_PATHS);
    expect(sent.authEvent.kind).toBe(NOSTR_KINDS.NIP98_AUTH);
    expect(sent.authEvent.tags).toEqual(
      expect.arrayContaining([
        ['u', ENDPOINT],
        ['method', 'POST'],
      ]),
    );
    expect(sent.authEvent.content).toBe('Purge listing pages');
    expect(verifyEvent(sent.authEvent)).toBe(true);
    expect(result.purgedCount).toBe(LISTING_PAGE_PATHS.length);
  });

  it('refuses to send without a signing account', async () => {
    const fetchMock = vi.fn();
    vi.stubGlobal('fetch', fetchMock);

    const readOnlySigner: NostrSigner = {
      ...buildSigner(),
      type: 'readOnly',
    };

    await expect(
      invalidateEdgeCache({
        signer: readOnlySigner,
        origin: ORIGIN,
        purpose: 'Purge',
        body: { paths: LISTING_PAGE_PATHS },
      }),
    ).rejects.toBeInstanceOf(CacheInvalidationError);
    await expect(
      invalidateEdgeCache({
        signer: null,
        origin: ORIGIN,
        purpose: 'Purge',
        body: { paths: LISTING_PAGE_PATHS },
      }),
    ).rejects.toBeInstanceOf(CacheInvalidationError);
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('surfaces the server error when the endpoint rejects the request', async () => {
    vi.stubGlobal(
      'fetch',
      vi
        .fn()
        .mockResolvedValue(
          jsonResponse(
            { error: 'Forbidden: only admins may purge by explicit paths' },
            403,
          ),
        ),
    );

    await expect(
      invalidateEdgeCache({
        signer: buildSigner(),
        origin: ORIGIN,
        purpose: 'Purge',
        body: { paths: LISTING_PAGE_PATHS },
      }),
    ).rejects.toThrow(/HTTP 403.*only admins may purge/);
  });

  it('reports a network failure with context', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn().mockRejectedValue(new TypeError('Failed to fetch')),
    );

    await expect(
      invalidateEdgeCache({
        signer: buildSigner(),
        origin: ORIGIN,
        purpose: 'Purge',
        body: { paths: LISTING_PAGE_PATHS },
      }),
    ).rejects.toThrow(/request failed: Failed to fetch/);
  });

  it('reports when the signer declines to sign and does not send', async () => {
    const fetchMock = vi.fn();
    vi.stubGlobal('fetch', fetchMock);

    const decliningSigner: NostrSigner = {
      ...buildSigner(),
      signEvent: async () => {
        throw new Error('User rejected the request');
      },
    };

    await expect(
      invalidateEdgeCache({
        signer: decliningSigner,
        origin: ORIGIN,
        purpose: 'Purge',
        body: { paths: LISTING_PAGE_PATHS },
      }),
    ).rejects.toThrow(/Could not sign.*User rejected the request/);
    expect(fetchMock).not.toHaveBeenCalled();
  });
});

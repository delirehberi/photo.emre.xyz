import { describe, it, expect, beforeEach, vi } from 'vitest';
import type { APIContext } from 'astro';
import { finalizeEvent } from 'nostr-tools/pure';
import { POST } from '../../src/pages/api/cache/invalidate';
import { generateNostrKeypair } from '../../src/lib/nostr/keys';
import { getSharedEdgeCache } from '../../src/lib/cache/edge-cache';
import { ADMIN_CHALLENGE_TIMEOUT_SECONDS } from '../../src/lib/nostr/config';
import {
  createFailingReplayDatabase,
  createSqliteReplayDatabase,
  localsWithReplayDatabase,
} from '../support/replay-database';

const adminKeypair = generateNostrKeypair();

// Treat one generated keypair as the configured admin without depending on env config.
vi.mock('../../src/lib/nostr/admin', async (importOriginal) => {
  const actual =
    await importOriginal<typeof import('../../src/lib/nostr/admin')>();
  return {
    ...actual,
    isAdmin: (pubkey: string | null | undefined) =>
      pubkey === adminKeypair.pubkey || actual.isAdmin(pubkey),
  };
});

const INVALIDATE_URL = 'https://photo.emre.xyz/api/cache/invalidate';
const ORIGIN = 'https://photo.emre.xyz';
const AUTH_EVENT_KIND = 27235;

type Keypair = ReturnType<typeof generateNostrKeypair>;

function signAuthEvent(
  keypair: Keypair,
  createdAt = Date.now(),
): ReturnType<typeof finalizeEvent> {
  return finalizeEvent(
    {
      kind: AUTH_EVENT_KIND,
      created_at: Math.floor(createdAt / 1000),
      tags: [
        ['u', INVALIDATE_URL],
        ['method', 'POST'],
      ],
      content: 'Invalidate cache',
    },
    keypair.secretKey,
  );
}

function buildContext(
  payload: Record<string, unknown>,
  locals: unknown = localsWithReplayDatabase(replayDatabase),
): APIContext {
  return {
    request: new Request(INVALIDATE_URL, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    }),
    locals,
  } as unknown as APIContext;
}

let replayDatabase = createSqliteReplayDatabase();

describe('POST /api/cache/invalidate', () => {
  const edgeCache = getSharedEdgeCache();

  beforeEach(() => {
    edgeCache.clearMemory();
    replayDatabase = createSqliteReplayDatabase();
  });

  it('returns 400 when request body is not valid JSON', async () => {
    const mockContext = {
      request: new Request(INVALIDATE_URL, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: 'invalid-json',
      }),
      locals: {},
    } as unknown as APIContext;

    const response = await POST(mockContext);
    expect(response.status).toBe(400);
    const data = await response.json();
    expect(data.error).toContain('Invalid JSON');
  });

  it('returns 401 when no authorization event or header is provided', async () => {
    const response = await POST(buildContext({ coordinate: '31922:abc:test' }));
    expect(response.status).toBe(401);
    const data = await response.json();
    expect(data.error).toContain('Missing authorization');
  });

  it('returns 401 when authorization signature is invalid', async () => {
    const keypair = generateNostrKeypair();
    const signedEvent = signAuthEvent(keypair);
    signedEvent.sig = 'f'.repeat(128);

    const response = await POST(
      buildContext({
        coordinate: `31922:${keypair.pubkey}:test`,
        authEvent: signedEvent,
      }),
    );
    expect(response.status).toBe(401);
    const data = await response.json();
    expect(data.error).toContain('signature');
  });

  it('returns 401 when the authorization event is outside the drift window', async () => {
    const keypair = generateNostrKeypair();
    const staleMs = (ADMIN_CHALLENGE_TIMEOUT_SECONDS + 60) * 1000;
    const staleEvent = signAuthEvent(keypair, Date.now() - staleMs);

    const response = await POST(
      buildContext({
        coordinate: `31922:${keypair.pubkey}:test`,
        authEvent: staleEvent,
      }),
    );
    expect(response.status).toBe(401);
    const data = await response.json();
    expect(data.error).toContain('expired');
  });

  it('returns 403 when non-admin user attempts to invalidate another pubkeys coordinate', async () => {
    const callerKeypair = generateNostrKeypair();
    const otherPubkey = 'a'.repeat(64);

    const response = await POST(
      buildContext({
        coordinate: `31922:${otherPubkey}:some-album`,
        authEvent: signAuthEvent(callerKeypair),
      }),
    );
    expect(response.status).toBe(403);
    const data = await response.json();
    expect(data.error).toContain('Forbidden');
  });

  it('returns 403 when a non-admin sends raw paths, even with their own coordinate', async () => {
    const callerKeypair = generateNostrKeypair();
    const victimAlbumUrl = `${ORIGIN}/album/victim-album`;
    await edgeCache.put(
      victimAlbumUrl,
      new Response('Victim Album', { status: 200 }),
    );

    const response = await POST(
      buildContext({
        coordinate: `31922:${callerKeypair.pubkey}:own-album`,
        paths: ['/album/victim-album'],
        authEvent: signAuthEvent(callerKeypair),
      }),
    );
    expect(response.status).toBe(403);
    expect(await edgeCache.match(victimAlbumUrl)).not.toBeNull();
  });

  it('returns 403 when a non-admin sends raw paths without any coordinate', async () => {
    const callerKeypair = generateNostrKeypair();
    const rootUrl = `${ORIGIN}/`;
    const eventsUrl = `${ORIGIN}/events`;
    await edgeCache.put(rootUrl, new Response('Home', { status: 200 }));
    await edgeCache.put(eventsUrl, new Response('Events', { status: 200 }));

    const response = await POST(
      buildContext({
        paths: ['/', '/events'],
        authEvent: signAuthEvent(callerKeypair),
      }),
    );
    expect(response.status).toBe(403);
    expect(await edgeCache.match(rootUrl)).not.toBeNull();
    expect(await edgeCache.match(eventsUrl)).not.toBeNull();
  });

  it('returns 403 when a non-admin purges by slug', async () => {
    const callerKeypair = generateNostrKeypair();
    const victimAlbumUrl = `${ORIGIN}/album/victim-album`;
    await edgeCache.put(
      victimAlbumUrl,
      new Response('Victim Album', { status: 200 }),
    );

    const response = await POST(
      buildContext({
        slug: 'victim-album',
        authEvent: signAuthEvent(callerKeypair),
      }),
    );
    expect(response.status).toBe(403);
    expect(await edgeCache.match(victimAlbumUrl)).not.toBeNull();
  });

  it('returns 403 when a non-admin sends a coordinate without a pubkey segment', async () => {
    const callerKeypair = generateNostrKeypair();
    const victimAlbumUrl = `${ORIGIN}/album/victim-album`;
    await edgeCache.put(
      victimAlbumUrl,
      new Response('Victim Album', { status: 200 }),
    );

    const response = await POST(
      buildContext({
        coordinate: 'victim-album',
        authEvent: signAuthEvent(callerKeypair),
      }),
    );
    expect(response.status).toBe(403);
    expect(await edgeCache.match(victimAlbumUrl)).not.toBeNull();
  });

  it('returns 400 when paths is not an array of strings', async () => {
    const response = await POST(
      buildContext({
        paths: '/album/x',
        authEvent: signAuthEvent(adminKeypair),
      }),
    );
    expect(response.status).toBe(400);
  });

  it('returns 200 and purges only the album and listing entries when the owner invalidates their own coordinate', async () => {
    const authorKeypair = generateNostrKeypair();
    const slug = 'berlin-event-2026';
    const coordinate = `31922:${authorKeypair.pubkey}:${slug}`;
    const slugUrl = `${ORIGIN}/album/${slug}`;
    const eventsUrl = `${ORIGIN}/events`;
    const unrelatedAlbumUrl = `${ORIGIN}/album/someone-else`;

    await edgeCache.put(slugUrl, new Response('Cached Album', { status: 200 }));
    await edgeCache.put(
      eventsUrl,
      new Response('Cached Events', { status: 200 }),
    );
    await edgeCache.put(
      unrelatedAlbumUrl,
      new Response('Other Album', { status: 200 }),
    );

    const response = await POST(
      buildContext({
        coordinate,
        authEvent: signAuthEvent(authorKeypair),
      }),
    );
    expect(response.status).toBe(200);
    const data = await response.json();
    expect(data.success).toBe(true);
    expect(data.purgedCount).toBeGreaterThan(0);

    expect(await edgeCache.match(slugUrl)).toBeNull();
    expect(await edgeCache.match(eventsUrl)).toBeNull();
    expect(await edgeCache.match(unrelatedAlbumUrl)).not.toBeNull();
  });

  it('returns 200 and purges any explicit path when the caller is admin', async () => {
    const someAlbumUrl = `${ORIGIN}/album/any-album`;
    await edgeCache.put(
      someAlbumUrl,
      new Response('Any Album', { status: 200 }),
    );

    const response = await POST(
      buildContext({
        paths: ['/album/any-album'],
        authEvent: signAuthEvent(adminKeypair),
      }),
    );
    expect(response.status).toBe(200);
    expect(await edgeCache.match(someAlbumUrl)).toBeNull();
  });
  describe('replay protection', () => {
    it('accepts a valid event the first time and rejects the same event the second time', async () => {
      const keypair = generateNostrKeypair();
      const payload = {
        coordinate: `31922:${keypair.pubkey}:replay-album`,
        authEvent: signAuthEvent(keypair),
      };

      const first = await POST(buildContext(payload));
      const second = await POST(buildContext(payload));

      expect(first.status).toBe(200);
      expect(second.status).toBe(401);
      const data = await second.json();
      expect(data.error).toContain('already used');
    });

    it('rejects the same event replayed through the Authorization header', async () => {
      const keypair = generateNostrKeypair();
      const event = signAuthEvent(keypair);
      const header = `Nostr ${btoa(JSON.stringify(event))}`;
      const send = () =>
        POST({
          request: new Request(INVALIDATE_URL, {
            method: 'POST',
            headers: {
              'Content-Type': 'application/json',
              Authorization: header,
            },
            body: JSON.stringify({
              coordinate: `31922:${keypair.pubkey}:replay-album`,
            }),
          }),
          locals: localsWithReplayDatabase(replayDatabase),
        } as unknown as APIContext);

      expect((await send()).status).toBe(200);
      expect((await send()).status).toBe(401);
    });

    it('lets exactly one of two simultaneous requests with the same event purge', async () => {
      const keypair = generateNostrKeypair();
      const payload = {
        coordinate: `31922:${keypair.pubkey}:replay-album`,
        authEvent: signAuthEvent(keypair),
      };

      const responses = await Promise.all([
        POST(buildContext(payload)),
        POST(buildContext(payload)),
      ]);

      expect(responses.map((response) => response.status).sort()).toEqual([
        200, 401,
      ]);
    });

    it('does not burn the event when the request is not authorized', async () => {
      const keypair = generateNostrKeypair();
      const event = signAuthEvent(keypair);

      const forbidden = await POST(
        buildContext({
          coordinate: `31922:${'a'.repeat(64)}:other`,
          authEvent: event,
        }),
      );
      const allowed = await POST(
        buildContext({
          coordinate: `31922:${keypair.pubkey}:mine`,
          authEvent: event,
        }),
      );

      expect(forbidden.status).toBe(403);
      expect(allowed.status).toBe(200);
    });

    it('refuses with 503 and purges nothing when the replay store fails', async () => {
      const keypair = generateNostrKeypair();
      const albumUrl = `${ORIGIN}/album/replay-album`;
      await edgeCache.put(albumUrl, new Response('Album', { status: 200 }));

      const response = await POST(
        buildContext(
          {
            coordinate: `31922:${keypair.pubkey}:replay-album`,
            authEvent: signAuthEvent(keypair),
          },
          localsWithReplayDatabase(createFailingReplayDatabase()),
        ),
      );

      expect(response.status).toBe(503);
      expect(response.headers.get('Retry-After')).toBe('30');
      expect(await edgeCache.match(albumUrl)).not.toBeNull();
    });

    it('refuses with 503 when the REPLAY_DB binding is missing', async () => {
      const keypair = generateNostrKeypair();

      const response = await POST(
        buildContext(
          {
            coordinate: `31922:${keypair.pubkey}:replay-album`,
            authEvent: signAuthEvent(keypair),
          },
          {},
        ),
      );

      expect(response.status).toBe(503);
    });
  });
});

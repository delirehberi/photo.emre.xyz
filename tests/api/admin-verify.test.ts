import { describe, it, expect, beforeEach, vi } from 'vitest';
import type { APIContext } from 'astro';
import { finalizeEvent } from 'nostr-tools/pure';
import { GET, POST } from '../../src/pages/api/admin/verify';
import { createAdminChallengeTemplate } from '../../src/lib/nostr/admin';
import { generateNostrKeypair } from '../../src/lib/nostr/keys';
import {
  createFailingReplayDatabase,
  createSqliteReplayDatabase,
  localsWithReplayDatabase,
} from '../support/replay-database';

const adminKeypair = vi.hoisted(() => {
  // Fixed test key, created before the hoisted config mock is evaluated.
  const secretKey = new Uint8Array(32).fill(7);
  return { secretKey };
});

vi.mock('../../src/lib/nostr/config', async (importOriginal) => {
  const actual =
    await importOriginal<typeof import('../../src/lib/nostr/config')>();
  const { getPublicKey } = await import('nostr-tools/pure');
  return {
    ...actual,
    ADMIN_PUBKEY: getPublicKey(adminKeypair.secretKey),
  };
});

const VERIFY_URL = 'http://localhost/api/admin/verify';
const CHALLENGE = 'photo-admin-challenge:1700000000:nonce123';

function signAdminEvent(
  template = createAdminChallengeTemplate(CHALLENGE, VERIFY_URL),
) {
  return finalizeEvent(template, adminKeypair.secretKey);
}

function buildVerifyContext(
  event: ReturnType<typeof signAdminEvent>,
  locals: unknown,
): APIContext {
  return {
    request: new Request(VERIFY_URL, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ event, challenge: CHALLENGE }),
    }),
    locals,
  } as unknown as APIContext;
}

describe('/api/admin/verify', () => {
  it('GET returns a fresh challenge with timestamp and expiration', async () => {
    const mockContext = {
      request: new Request('http://localhost/api/admin/verify'),
      locals: {},
    } as unknown as APIContext;

    const response = await GET(mockContext);
    expect(response.status).toBe(200);

    const json = (await response.json()) as {
      challenge: string;
      timestamp: number;
      expiresAt: number;
    };

    expect(json.challenge).toBeDefined();
    expect(json.timestamp).toBeGreaterThan(0);
    expect(json.expiresAt).toBeGreaterThan(json.timestamp);
  });

  it('POST returns 400 when body is malformed or missing parameters', async () => {
    const mockContext = {
      request: new Request('http://localhost/api/admin/verify', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({}),
      }),
      locals: {},
    } as unknown as APIContext;

    const response = await POST(mockContext);
    expect(response.status).toBe(400);
    const json = (await response.json()) as { error: string };
    expect(json.error).toContain('Missing required fields');
  });

  it('POST returns 401 when signed challenge does not match ADMIN_PUBKEY', async () => {
    const nonAdminKeypair = generateNostrKeypair();
    const challenge = 'photo-admin-challenge:1700000000:nonce123';
    const template = createAdminChallengeTemplate(challenge);
    const signedEvent = finalizeEvent(template, nonAdminKeypair.secretKey);

    const mockContext = {
      request: new Request('http://localhost/api/admin/verify', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ event: signedEvent, challenge }),
      }),
      locals: {},
    } as unknown as APIContext;

    const response = await POST(mockContext);
    expect(response.status).toBe(401);
    const json = (await response.json()) as { error: string; valid: boolean };
    expect(json.valid).toBe(false);
    expect(json.error).toContain('Unauthorized pubkey');
  });
  describe('replay protection', () => {
    let replayDatabase = createSqliteReplayDatabase();

    beforeEach(() => {
      replayDatabase = createSqliteReplayDatabase();
    });

    it('accepts a valid admin event once and rejects the same event afterwards', async () => {
      const event = signAdminEvent();
      const locals = localsWithReplayDatabase(replayDatabase);

      const first = await POST(buildVerifyContext(event, locals));
      const second = await POST(buildVerifyContext(event, locals));

      expect(first.status).toBe(200);
      expect(((await first.json()) as { isAdmin: boolean }).isAdmin).toBe(true);
      expect(second.status).toBe(401);
      const data = (await second.json()) as { error: string; valid: boolean };
      expect(data.valid).toBe(false);
      expect(data.error).toContain('already used');
    });

    it('lets exactly one of two simultaneous requests with the same event pass', async () => {
      const event = signAdminEvent();
      const locals = localsWithReplayDatabase(replayDatabase);

      const responses = await Promise.all([
        POST(buildVerifyContext(event, locals)),
        POST(buildVerifyContext(event, locals)),
      ]);

      expect(responses.map((response) => response.status).sort()).toEqual([
        200, 401,
      ]);
    });

    it('does not record an event that failed verification', async () => {
      const event = signAdminEvent();
      const tampered = { ...event, content: 'tampered' };

      const response = await POST(
        buildVerifyContext(tampered, localsWithReplayDatabase(replayDatabase)),
      );

      expect(response.status).toBe(401);
      expect(replayDatabase.rowCount()).toBe(0);
    });

    it('refuses with 503 when the replay store fails', async () => {
      const response = await POST(
        buildVerifyContext(
          signAdminEvent(),
          localsWithReplayDatabase(createFailingReplayDatabase()),
        ),
      );

      expect(response.status).toBe(503);
      expect(response.headers.get('Retry-After')).toBe('30');
      expect(((await response.json()) as { valid: boolean }).valid).toBe(false);
    });

    it('refuses with 503 when the REPLAY_DB binding is missing', async () => {
      const response = await POST(buildVerifyContext(signAdminEvent(), {}));

      expect(response.status).toBe(503);
    });
  });
});

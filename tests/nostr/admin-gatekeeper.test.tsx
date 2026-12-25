import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { EffectCallback } from 'react';
import { renderToString } from 'react-dom/server';
import {
  finalizeEvent,
  generateSecretKey,
  getPublicKey,
} from 'nostr-tools/pure';
import { AdminGatekeeper } from '../../src/components/admin/AdminGatekeeper';
import type { AuthContextValue } from '../../src/lib/nostr/auth/types';
import type { NostrSigner } from '../../src/lib/nostr/signer/types';
import type { NostrEvent } from '../../src/lib/nostr/types';

const harness = vi.hoisted(() => ({
  auth: {} as AuthContextValue,
  state: null as unknown,
  effect: undefined as EffectCallback | undefined,
}));
vi.mock('../../src/lib/nostr/auth/context', () => ({
  useAuth: () => harness.auth,
}));
vi.mock('../../src/components/auth/AuthModal', () => ({
  AuthModal: () => null,
}));
vi.mock('react', async (importOriginal) => {
  const react = await importOriginal<typeof import('react')>();
  return {
    ...react,
    // Run the gate's effects explicitly: the project uses Node/SSR tests without a DOM.
    useEffect: (effect: EffectCallback) => {
      harness.effect = effect;
    },
    useState: <T,>(initial: T) =>
      initial === null
        ? [
            harness.state as T,
            (value: T) => {
              harness.state = value;
            },
          ]
        : react.useState(initial),
  };
});

const secretKey = generateSecretKey();
const pubkey = getPublicKey(secretKey);
const origin = 'http://localhost:4321';
const endpoint = `${origin}/api/admin/verify`;
const protectedContent = 'PRIVATE ADMIN SCREEN';
const fetchMock = vi.fn<typeof fetch>();
let cleanup: ReturnType<EffectCallback>;

function render() {
  return renderToString(<AdminGatekeeper>{protectedContent}</AdminGatekeeper>);
}
function start() {
  render();
  cleanup = harness.effect?.();
}
function acceptChallenge() {
  fetchMock.mockResolvedValueOnce(Response.json({ challenge: 'server-nonce' }));
}
function acceptVerification() {
  fetchMock.mockResolvedValueOnce(
    Response.json({ success: true, valid: true, isAdmin: true, pubkey }),
  );
}

beforeEach(() => {
  harness.state = null;
  harness.effect = undefined;
  cleanup = undefined;
  fetchMock.mockReset();
  vi.stubGlobal('fetch', fetchMock);
  vi.stubGlobal('window', { location: { origin } });
  const signer: NostrSigner = {
    type: 'privateKey',
    getPublicKey: async () => pubkey,
    signEvent: vi.fn(async (template) => finalizeEvent(template, secretKey)),
  };
  harness.auth = {
    user: { pubkey, npub: 'admin-npub', type: 'privateKey', isAdmin: true },
    signer,
    status: 'authenticated',
    error: null,
    logout: vi.fn(),
    loginReadOnly: vi.fn(),
    loginWithBunker: vi.fn(),
    loginWithNip46Signer: vi.fn(),
    loginWithNip07: vi.fn(),
    loginWithPrivateKey: vi.fn(),
  };
});
afterEach(() => {
  if (typeof cleanup === 'function') cleanup();
  vi.unstubAllGlobals();
  vi.useRealTimers();
});

describe('admin signed server gate', () => {
  it.each(['readOnly', 'readOnlyUser', 'missing', 'nonAdmin'] as const)(
    'rejects %s access without requesting verification',
    (mode) => {
      if (mode === 'readOnly') {
        harness.auth.signer = { ...harness.auth.signer!, type: 'readOnly' };
      } else if (mode === 'readOnlyUser') {
        harness.auth.user = { ...harness.auth.user!, type: 'readOnly' };
      } else if (mode === 'missing') {
        harness.auth.signer = null;
      } else {
        harness.auth.user = { ...harness.auth.user!, isAdmin: false };
      }
      start();
      expect(render()).not.toContain(protectedContent);
      expect(render()).toContain('Erişim Reddedildi');
      expect(fetchMock).not.toHaveBeenCalled();
    },
  );

  it('holds back SSR and pending content, then accepts a signed current-origin NIP-98 server check', async () => {
    acceptChallenge();
    acceptVerification();
    expect(render()).not.toContain(protectedContent);
    start();
    await vi.waitFor(() => expect(render()).toContain(protectedContent));
    const [url, request] = fetchMock.mock.calls[1];
    expect(url).toBe(endpoint);
    expect(request?.method).toBe('POST');
    const body = JSON.parse(String(request?.body)) as {
      challenge: string;
      event: NostrEvent;
    };
    expect(body.challenge).toBe('server-nonce');
    expect(body.event).toMatchObject({ kind: 27235, pubkey });
    expect(body.event.tags).toEqual(
      expect.arrayContaining([
        ['u', endpoint],
        ['method', 'POST'],
        ['challenge', 'server-nonce'],
      ]),
    );
  });

  it('rejects a signer permission refusal', async () => {
    acceptChallenge();
    vi.mocked(harness.auth.signer!.signEvent).mockRejectedValueOnce(
      new Error('User denied'),
    );
    start();
    await vi.waitFor(() => expect(render()).toContain('Erişim Reddedildi'));
    expect(render()).not.toContain(protectedContent);
  });

  it('rejects an event signed by a different identity', async () => {
    acceptChallenge();
    acceptVerification();
    vi.mocked(harness.auth.signer!.signEvent).mockImplementationOnce(
      async (template) => finalizeEvent(template, generateSecretKey()),
    );
    start();
    await vi.waitFor(() => expect(render()).toContain('Erişim Reddedildi'));
  });

  it.each([401, 403])('rejects server status %s', async (status) => {
    acceptChallenge();
    fetchMock.mockResolvedValueOnce(new Response(null, { status }));
    start();
    await vi.waitFor(() => expect(render()).toContain('Erişim Reddedildi'));
  });

  it.each([
    { valid: false },
    { success: true, valid: true, isAdmin: true, pubkey: 'other-key' },
  ])(
    'rejects an unsuccessful or mismatched verification response',
    async (body) => {
      acceptChallenge();
      fetchMock.mockResolvedValueOnce(Response.json(body));
      start();
      await vi.waitFor(() => expect(render()).toContain('Erişim Reddedildi'));
      expect(render()).not.toContain(protectedContent);
    },
  );

  it.each([
    'network',
    'challenge',
    'challengeServer',
    'json',
    'server',
  ] as const)('shows an error on %s failure', async (failure) => {
    if (failure === 'network')
      fetchMock.mockRejectedValueOnce(new Error('offline'));
    if (failure === 'challenge')
      fetchMock.mockResolvedValueOnce(Response.json({}));
    if (failure === 'challengeServer')
      fetchMock.mockResolvedValueOnce(new Response(null, { status: 503 }));
    if (failure === 'json')
      fetchMock.mockResolvedValueOnce(new Response('not json'));
    if (failure === 'server') {
      acceptChallenge();
      fetchMock.mockResolvedValueOnce(new Response(null, { status: 500 }));
    }
    start();
    await vi.waitFor(() =>
      expect(render()).toContain('Yönetici doğrulaması başarısız oldu'),
    );
    expect(render()).not.toContain(protectedContent);
  });

  it('immediately hides verified content after logout, identity, or signer changes', async () => {
    acceptChallenge();
    acceptVerification();
    start();
    await vi.waitFor(() => expect(render()).toContain(protectedContent));
    const original = harness.auth;
    harness.auth = { ...original, signer: { ...original.signer! } };
    expect(render()).not.toContain(protectedContent);
    harness.auth = {
      ...original,
      user: { ...original.user!, pubkey: 'another-key' },
    };
    expect(render()).not.toContain(protectedContent);
    harness.auth = { ...original, user: null, signer: null, status: 'idle' };
    expect(render()).not.toContain(protectedContent);
  });

  it('ignores a late signer result after cleanup and aborts the request', async () => {
    acceptChallenge();
    const resolveSignature =
      Promise.withResolvers<Awaited<ReturnType<NostrSigner['signEvent']>>>();
    const sign = vi.mocked(harness.auth.signer!.signEvent);
    sign.mockReturnValueOnce(resolveSignature.promise);
    start();
    await vi.waitFor(() => expect(sign).toHaveBeenCalled());
    if (typeof cleanup === 'function') cleanup();
    const signal = fetchMock.mock.calls[0][1]?.signal;
    expect(signal?.aborted).toBe(true);
    resolveSignature.resolve(finalizeEvent(sign.mock.calls[0][0], secretKey));
    await resolveSignature.promise;
    await Promise.resolve();
    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(render()).not.toContain(protectedContent);
  });

  it('times out an unanswered challenge and ignores its late response', async () => {
    vi.useFakeTimers();
    const response = Promise.withResolvers<Response>();
    fetchMock.mockReturnValueOnce(response.promise);
    start();
    await vi.advanceTimersByTimeAsync(60_000);
    expect(render()).toContain('Yönetici doğrulaması başarısız oldu');
    response.resolve(Response.json({ challenge: 'late' }));
    await vi.advanceTimersByTimeAsync(0);
    expect(render()).not.toContain(protectedContent);
  });
});

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { renderToString } from 'react-dom/server';
import type { EffectCallback } from 'react';
import {
  AuthProvider,
  DEFAULT_AUTH_CONTEXT,
  useAuth,
} from '../nostr/auth/context';
import { generateNostrKeypair } from '../nostr/keys';
import { bunkerUriSession } from './bunker-session';
import { installSecretStorage } from './storage-test-support';

const effects = vi.hoisted(() => [] as EffectCallback[]);
vi.mock('react', async (importOriginal) => {
  const react = await importOriginal<typeof import('react')>();
  return {
    ...react,
    useEffect: (effect: EffectCallback) => {
      effects.push(effect);
    },
  };
});

vi.mock('../nostr/pool', () => ({
  getSharedRelayPool: () => ({
    queryOne: vi.fn().mockResolvedValue(null),
  }),
}));

const signer = vi.hoisted(() => ({ pubkey: '' }));
vi.mock('../nostr/signer', async (importOriginal) => {
  const actual = await importOriginal<typeof import('../nostr/signer')>();
  const createFromBunkerInput = vi.fn(async () => ({
    type: 'nip46',
    getPublicKey: async () => signer.pubkey,
    close: vi.fn(),
  }));
  return {
    ...actual,
    Nip46Signer: Object.assign(actual.Nip46Signer, { createFromBunkerInput }),
  };
});

const LEGACY_NAME = 'photo_auth_bunker_uri';
const ENCRYPTED_NAME = `${LEGACY_NAME}_encrypted`;

describe('bunker URI persistence', () => {
  let browser: ReturnType<typeof installSecretStorage>;
  let auth = DEFAULT_AUTH_CONTEXT;
  let cleanups: ReturnType<EffectCallback>[] = [];
  const keys = generateNostrKeypair();
  const bunkerUri = `bunker://${keys.pubkey}?relay=wss%3A%2F%2Frelay.example.com&secret=pairing-secret`;
  function Consumer() {
    auth = useAuth();
    return null;
  }
  const render = () =>
    renderToString(
      <AuthProvider>
        <Consumer />
      </AuthProvider>,
    );

  beforeEach(() => {
    effects.length = 0;
    signer.pubkey = keys.pubkey;
    browser = installSecretStorage();
    vi.stubGlobal('window', {
      ...window,
      location: { href: '/' },
      dispatchEvent: vi.fn(),
    });
    render();
  });
  afterEach(() => {
    cleanups.forEach((cleanup) => {
      if (typeof cleanup === 'function') cleanup();
    });
    cleanups = [];
    auth.logout();
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });

  it('stores the URI encrypted after loginWithBunker and removes it on logout', async () => {
    await auth.loginWithBunker(bunkerUri);
    expect(browser.localStorage.getItem(LEGACY_NAME)).toBeNull();
    expect(browser.localStorage.getItem(ENCRYPTED_NAME)).not.toContain(
      'pairing-secret',
    );
    expect(await bunkerUriSession.read()).toBe(bunkerUri);
    auth.logout();
    expect(browser.localStorage.length).toBe(0);
  });

  it('migrates a plain-text URI and restores the session after reload', async () => {
    browser.localStorage.setItem('photo_auth_type', 'nip46');
    browser.localStorage.setItem(LEGACY_NAME, bunkerUri);
    cleanups = effects.map((effect) => effect());
    await vi.waitFor(() => {
      render();
      expect(auth.user?.pubkey).toBe(keys.pubkey);
    });
    expect(browser.localStorage.getItem(LEGACY_NAME)).toBeNull();
    expect(browser.localStorage.getItem(ENCRYPTED_NAME)).not.toBeNull();
    expect(await bunkerUriSession.read()).toBe(bunkerUri);
  });

  it('clears the saved session when the stored URI is missing', async () => {
    browser.localStorage.setItem('photo_auth_type', 'nip46');
    cleanups = effects.map((effect) => effect());
    await vi.waitFor(() =>
      expect(browser.localStorage.getItem('photo_auth_type')).toBeNull(),
    );
  });

  it('does not authenticate when encrypted persistence fails', async () => {
    vi.stubGlobal('indexedDB', undefined);
    await expect(auth.loginWithBunker(bunkerUri)).rejects.toThrow(
      'unavailable',
    );
    expect(browser.localStorage.getItem(LEGACY_NAME)).toBeNull();
    expect(browser.localStorage.getItem(ENCRYPTED_NAME)).toBeNull();
  });
});

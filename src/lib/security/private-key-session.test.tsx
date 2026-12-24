import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { renderToString } from 'react-dom/server';
import type { EffectCallback } from 'react';
import {
  AuthProvider,
  DEFAULT_AUTH_CONTEXT,
  useAuth,
} from '../nostr/auth/context';
import { generateNostrKeypair } from '../nostr/keys';
import {
  privateKeySession,
  restorePrivateKeySession,
} from './private-key-session';
import { installSecretStorage } from './storage-test-support';
import { storeNWC } from '../lightning/nwc';
import { NWC_STORAGE_KEY } from '../lightning/config';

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

const LEGACY_NAME = 'photo_auth_session_sec';
const ENCRYPTED_NAME = `${LEGACY_NAME}_encrypted`;

describe('private-key session persistence', () => {
  let browser: ReturnType<typeof installSecretStorage>;
  let auth = DEFAULT_AUTH_CONTEXT;
  let cleanups: ReturnType<EffectCallback>[] = [];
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

  it('migrates both legacy secrets on page mount without opening a payment modal', async () => {
    const keys = generateNostrKeypair();
    browser.sessionStorage.setItem(LEGACY_NAME, keys.hexSecretKey);
    browser.localStorage.setItem('photo_auth_type', 'privateKey');
    browser.localStorage.setItem('photo_auth_pubkey', keys.pubkey);
    browser.localStorage.setItem(
      NWC_STORAGE_KEY,
      `nostr+walletconnect://${keys.pubkey}?relay=wss%3A%2F%2Frelay.example.com&secret=${keys.hexSecretKey}`,
    );
    cleanups = effects.map((effect) => effect());
    await vi.waitFor(() => {
      render();
      expect(auth.user?.pubkey).toBe(keys.pubkey);
      expect(
        browser.localStorage.getItem(`${NWC_STORAGE_KEY}_encrypted`),
      ).not.toBeNull();
    });
    expect(browser.sessionStorage.getItem(LEGACY_NAME)).toBeNull();
    expect(browser.localStorage.getItem(NWC_STORAGE_KEY)).toBeNull();
    expect(await privateKeySession.read()).toBe(keys.hexSecretKey);
  });

  it('persists an encrypted nsec login and removes auth and wallet secrets on logout', async () => {
    const keys = generateNostrKeypair();
    await auth.loginWithPrivateKey(keys.nsec);
    render();
    expect(auth.user?.pubkey).toBe(keys.pubkey);
    expect(browser.sessionStorage.getItem(LEGACY_NAME)).toBeNull();
    expect(browser.sessionStorage.getItem(ENCRYPTED_NAME)).not.toContain(
      keys.hexSecretKey,
    );
    expect(await privateKeySession.read()).toBe(keys.hexSecretKey);
    const walletUri = `nostr+walletconnect://${keys.pubkey}?relay=wss%3A%2F%2Frelay.example.com&secret=${keys.hexSecretKey}`;
    await storeNWC(walletUri);
    auth.logout();
    expect(browser.sessionStorage.length).toBe(0);
    expect(browser.localStorage.length).toBe(0);
  });

  it('migrates the old auth session and restores sign-in after reload', async () => {
    const keys = generateNostrKeypair();
    browser.sessionStorage.setItem(LEGACY_NAME, keys.hexSecretKey);
    const login = vi.fn().mockResolvedValue(undefined);
    const failure = vi.fn();
    restorePrivateKeySession(login, failure);
    await vi.waitFor(() =>
      expect(login).toHaveBeenCalledWith(keys.hexSecretKey),
    );
    expect(failure).not.toHaveBeenCalled();
    expect(browser.sessionStorage.getItem(LEGACY_NAME)).toBeNull();
    login.mockClear();
    restorePrivateKeySession(login, failure);
    await vi.waitFor(() =>
      expect(login).toHaveBeenCalledWith(keys.hexSecretKey),
    );
  });

  it('does not apply restoration after cancellation or logout', async () => {
    await privateKeySession.write(generateNostrKeypair().hexSecretKey);
    const login = vi.fn().mockResolvedValue(undefined);
    const failure = vi.fn();
    const cancel = restorePrivateKeySession(login, failure);
    cancel();
    await privateKeySession.read();
    expect(login).not.toHaveBeenCalled();
    restorePrivateKeySession(login, failure);
    auth.logout();
    await vi.waitFor(() => expect(failure).toHaveBeenCalled());
    expect(login).not.toHaveBeenCalled();
    expect(browser.sessionStorage.length).toBe(0);
  });

  it('does not leave the restored session connecting forever when its secret is missing', async () => {
    const failure = vi.fn();
    restorePrivateKeySession(vi.fn(), failure);
    await vi.waitFor(() => expect(failure).toHaveBeenCalled());
  });

  it('clears the saved private key when switching to read-only login', async () => {
    const keys = generateNostrKeypair();
    await privateKeySession.write(keys.hexSecretKey);
    await auth.loginReadOnly(keys.pubkey);
    expect(browser.sessionStorage.length).toBe(0);
  });

  it('does not authenticate when encrypted persistence fails', async () => {
    vi.stubGlobal('indexedDB', undefined);
    await expect(
      auth.loginWithPrivateKey(generateNostrKeypair().nsec),
    ).rejects.toThrow('unavailable');
    render();
    expect(auth.user).toBeNull();
    expect(auth.status).toBe('error');
    expect(browser.sessionStorage.length).toBe(0);
  });
});

import { beforeEach, afterEach, describe, expect, it, vi } from 'vitest';
import { EncryptedSecretStorage } from './encrypted-storage';
import { getStorageKey } from './storage-key';
import { installSecretStorage } from './storage-test-support';

const LEGACY_NAME = 'test_secret';
const ENCRYPTED_NAME = `${LEGACY_NAME}_encrypted`;
const SECRET = 'a secret that must never be stored in plaintext';

describe('encrypted browser storage', () => {
  let browser: ReturnType<typeof installSecretStorage>;
  beforeEach(() => {
    browser = installSecretStorage();
  });
  afterEach(() => {
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });
  const session = () =>
    new EncryptedSecretStorage(() => window.sessionStorage, LEGACY_NAME);

  it('encrypts with a non-extractable key and decrypts after a page reload', async () => {
    await session().write(SECRET);
    const encrypted = browser.sessionStorage.getItem(ENCRYPTED_NAME);
    expect(encrypted).not.toContain(SECRET);
    expect(browser.sessionStorage.getItem(LEGACY_NAME)).toBeNull();
    expect(await session().read()).toBe(SECRET);
    const key = await getStorageKey(false);
    expect(key.extractable).toBe(false);
    await expect(crypto.subtle.exportKey('raw', key)).rejects.toThrow();
    expect(browser.keys.size).toBe(1);
  });

  it('uses a fresh IV on every save', async () => {
    const storage = session();
    await storage.write(SECRET);
    const first = browser.sessionStorage.getItem(ENCRYPTED_NAME);
    await storage.write(SECRET);
    expect(browser.sessionStorage.getItem(ENCRYPTED_NAME)).not.toBe(first);
    expect(await storage.read()).toBe(SECRET);
  });

  it('migrates plaintext once and keeps it out of browser storage', async () => {
    browser.sessionStorage.setItem(LEGACY_NAME, SECRET);
    expect(await session().read()).toBe(SECRET);
    expect(browser.sessionStorage.getItem(LEGACY_NAME)).toBeNull();
    expect(browser.sessionStorage.getItem(ENCRYPTED_NAME)).not.toContain(
      SECRET,
    );
    expect(await session().read()).toBe(SECRET);
  });

  it('prefers existing ciphertext and removes stale plaintext', async () => {
    await session().write(SECRET);
    browser.sessionStorage.setItem(LEGACY_NAME, 'stale');
    expect(await session().read()).toBe(SECRET);
    expect(browser.sessionStorage.getItem(LEGACY_NAME)).toBeNull();
  });

  it('does not retain plaintext when migration encryption is unavailable', async () => {
    browser.sessionStorage.setItem(LEGACY_NAME, SECRET);
    vi.stubGlobal('indexedDB', undefined);
    await expect(session().read()).rejects.toThrow('Please reconnect');
    expect(browser.sessionStorage.length).toBe(0);
  });

  it('rejects tampered ciphertext and clears the unusable record', async () => {
    await session().write(SECRET);
    const raw = browser.sessionStorage.getItem(ENCRYPTED_NAME)!;
    const envelope = JSON.parse(raw) as { ciphertext: string };
    envelope.ciphertext = btoa('tampered');
    browser.sessionStorage.setItem(ENCRYPTED_NAME, JSON.stringify(envelope));
    await expect(session().read()).rejects.toThrow('Please reconnect');
    expect(browser.sessionStorage.length).toBe(0);
  });

  it.each(['not JSON', JSON.stringify({ version: 99 })])(
    'rejects malformed or unsupported records: %s',
    async (record) => {
      browser.sessionStorage.setItem(ENCRYPTED_NAME, record);
      await expect(session().read()).rejects.toThrow('Please reconnect');
      expect(browser.sessionStorage.length).toBe(0);
    },
  );

  it('binds ciphertext to its storage slot', async () => {
    await session().write(SECRET);
    browser.localStorage.setItem(
      'wallet_encrypted',
      browser.sessionStorage.getItem(ENCRYPTED_NAME)!,
    );
    const wallet = new EncryptedSecretStorage(
      () => window.localStorage,
      'wallet',
    );
    await expect(wallet.read()).rejects.toThrow('Please reconnect');
  });

  it('fails closed if the IndexedDB key has been deleted', async () => {
    await session().write(SECRET);
    browser.keys.clear();
    await expect(session().read()).rejects.toThrow('Please reconnect');
    expect(browser.sessionStorage.length).toBe(0);
  });

  it('preserves separate session and wallet lifetimes using one key', async () => {
    const wallet = new EncryptedSecretStorage(
      () => window.localStorage,
      'wallet',
    );
    await Promise.all([session().write(SECRET), wallet.write('wallet uri')]);
    expect(browser.keys.size).toBe(1);
    browser.sessionStorage.clear();
    expect(await session().read()).toBeNull();
    expect(await wallet.read()).toBe('wallet uri');
  });

  it('prevents a pending save or migration from restoring a cleared secret', async () => {
    const storage = session();
    const save = storage.write(SECRET);
    storage.remove();
    await expect(save).rejects.toMatchObject({ name: 'AbortError' });
    browser.sessionStorage.setItem(LEGACY_NAME, SECRET);
    const migration = storage.read();
    storage.remove();
    expect(await migration).toBeNull();
    expect(browser.sessionStorage.length).toBe(0);
  });

  it('reports storage write failures without a plaintext fallback and allows retry', async () => {
    const storage = session();
    vi.spyOn(browser.sessionStorage, 'setItem').mockImplementationOnce(() => {
      throw new Error('Quota exceeded');
    });
    await expect(storage.write(SECRET)).rejects.toThrow('Quota exceeded');
    expect(browser.sessionStorage.length).toBe(0);
    await storage.write(SECRET);
    expect(await storage.read()).toBe(SECRET);
  });

  it.each(['write', 'migration'] as const)(
    'keeps a cleared secret deleted when in-flight %s finishes',
    async (operation) => {
      let release!: () => void;
      let started!: () => void;
      const blocked = new Promise<void>((resolve) => {
        release = resolve;
      });
      const encrypting = new Promise<void>((resolve) => {
        started = resolve;
      });
      const encrypt = crypto.subtle.encrypt.bind(crypto.subtle);
      vi.spyOn(crypto.subtle, 'encrypt').mockImplementationOnce(
        async (...args) => {
          started();
          await blocked;
          return encrypt(...args);
        },
      );
      const storage = session();
      if (operation === 'migration')
        browser.sessionStorage.setItem(LEGACY_NAME, SECRET);
      const pending =
        operation === 'write' ? storage.write(SECRET) : storage.read();
      await encrypting;
      expect(browser.sessionStorage.getItem(LEGACY_NAME)).toBeNull();
      storage.remove();
      release();
      if (operation === 'write')
        await expect(pending).rejects.toMatchObject({ name: 'AbortError' });
      else expect(await pending).toBeNull();
      expect(browser.sessionStorage.length).toBe(0);
    },
  );
});

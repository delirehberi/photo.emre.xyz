import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { getStorageKey } from './storage-key';
import { installSecretStorage } from './storage-test-support';

describe('IndexedDB encryption key lifecycle', () => {
  let browser: ReturnType<typeof installSecretStorage>;
  beforeEach(() => {
    browser = installSecretStorage();
  });
  afterEach(() => {
    vi.useRealTimers();
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });

  it('reuses the committed key when two pages initialize concurrently', async () => {
    const [first, second] = await Promise.all([
      getStorageKey(true),
      getStorageKey(true),
    ]);
    expect(browser.keys.size).toBe(1);
    const iv = crypto.getRandomValues(new Uint8Array(12));
    const plaintext = new TextEncoder().encode('concurrent first use');
    const encrypted = await crypto.subtle.encrypt(
      { name: 'AES-GCM', iv },
      first,
      plaintext,
    );
    expect(
      await crypto.subtle.decrypt({ name: 'AES-GCM', iv }, second, encrypted),
    ).toEqual(plaintext.buffer);
    expect(first.extractable).toBe(false);
    expect(second.extractable).toBe(false);
  });

  it('reports an IndexedDB open failure', async () => {
    vi.stubGlobal('indexedDB', {
      open: () => {
        const request = {
          error: new DOMException('Denied'),
          onerror: null as (() => void) | null,
        };
        queueMicrotask(() => request.onerror?.());
        return request;
      },
    });
    await expect(getStorageKey(false)).rejects.toThrow(
      'Cannot open encrypted storage',
    );
  });

  it('times out a blocked database open and closes a late connection', async () => {
    vi.useFakeTimers();
    const request = {
      result: browser.database,
      onsuccess: null as (() => void) | null,
      onerror: null,
      onupgradeneeded: null,
    };
    browser.indexedDB.open.mockReturnValueOnce(request);
    const rejected = expect(getStorageKey(false)).rejects.toThrow('Timed out');
    await vi.advanceTimersByTimeAsync(5000);
    await rejected;
    request.onsuccess?.();
    expect(browser.database.close).toHaveBeenCalled();
  });

  it('reports aborted key transactions and closes the connection', async () => {
    const transaction = browser.database.transaction();
    transaction.objectStore = () => ({
      add: vi.fn(),
      get: () => {
        queueMicrotask(() => transaction.abort());
        return { result: undefined, onsuccess: null };
      },
    });
    browser.database.transaction.mockReturnValueOnce(transaction);
    await expect(getStorageKey(false)).rejects.toThrow(
      'Cannot access encrypted storage key',
    );
    expect(browser.database.close).toHaveBeenCalled();
  });
});

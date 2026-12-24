import { vi } from 'vitest';

export function createMemoryStorage(): Storage {
  const values = new Map<string, string>();
  return {
    get length() {
      return values.size;
    },
    key: (index) => Array.from(values.keys())[index] ?? null,
    getItem: (name) => values.get(name) ?? null,
    setItem: (name, value) => {
      values.set(name, value);
    },
    removeItem: (name) => {
      values.delete(name);
    },
    clear: () => values.clear(),
  };
}

// Only the IndexedDB event/transaction boundary is faked; encryption and
// structured-cloning the non-extractable CryptoKey use the real runtime APIs.
export function installSecretStorage() {
  const keys = new Map<string, CryptoKey>();
  const localStorage = createMemoryStorage();
  const sessionStorage = createMemoryStorage();
  const database = {
    close: vi.fn(),
    createObjectStore: vi.fn(),
    transaction: vi.fn(() => {
      const transaction = {
        oncomplete: null as (() => void) | null,
        onabort: null as (() => void) | null,
        error: null,
        abort: () => transaction.onabort?.(),
        objectStore: () => ({
          add: (key: CryptoKey, name: string) =>
            keys.set(name, structuredClone(key)),
          get: (name: string) => {
            const request = {
              result: undefined as CryptoKey | undefined,
              onsuccess: null as (() => void) | null,
            };
            queueMicrotask(() => {
              request.result = keys.get(name);
              request.onsuccess?.();
              transaction.oncomplete?.();
            });
            return request;
          },
        }),
      };
      return transaction;
    }),
  };
  const indexedDB = {
    open: vi.fn(() => {
      const request = {
        result: database,
        onsuccess: null as (() => void) | null,
        onupgradeneeded: null as (() => void) | null,
        onerror: null as (() => void) | null,
      };
      queueMicrotask(() => request.onsuccess?.());
      return request;
    }),
  };
  vi.stubGlobal('window', { localStorage, sessionStorage });
  vi.stubGlobal('indexedDB', indexedDB);
  return { keys, localStorage, sessionStorage, indexedDB, database };
}

const DATABASE_NAME = 'photo_secret_storage';
const DATABASE_VERSION = 1;
const KEY_STORE = 'keys';
const KEY_ID = 'browser-secrets';
const STORAGE_TIMEOUT_MS = 5000;
const KEY_LENGTH_BITS = 256;

function openDatabase(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const request = indexedDB.open(DATABASE_NAME, DATABASE_VERSION);
    let expired = false;
    const timer = setTimeout(() => {
      expired = true;
      reject(new Error('Timed out opening encrypted storage'));
    }, STORAGE_TIMEOUT_MS);
    request.onupgradeneeded = () => request.result.createObjectStore(KEY_STORE);
    request.onerror = () => {
      clearTimeout(timer);
      reject(
        new Error('Cannot open encrypted storage', { cause: request.error }),
      );
    };
    request.onsuccess = () => {
      clearTimeout(timer);
      if (expired) return request.result.close();
      request.result.onversionchange = () => request.result.close();
      resolve(request.result);
    };
  });
}

function readOrCreateKey(
  database: IDBDatabase,
  candidate: CryptoKey | undefined,
): Promise<CryptoKey> {
  return new Promise((resolve, reject) => {
    // A readwrite transaction serializes first use across tabs. Never overwrite
    // a key another tab committed while this tab was generating its candidate.
    const transaction = database.transaction(KEY_STORE, 'readwrite');
    const store = transaction.objectStore(KEY_STORE);
    const request = store.get(KEY_ID);
    let key: CryptoKey | undefined;
    const timer = setTimeout(() => transaction.abort(), STORAGE_TIMEOUT_MS);
    request.onsuccess = () => {
      key = request.result as CryptoKey | undefined;
      if (!key && candidate) {
        key = candidate;
        store.add(key, KEY_ID);
      }
    };
    transaction.oncomplete = () => {
      clearTimeout(timer);
      if (key) resolve(key);
      else reject(new Error('Encrypted storage key is missing'));
    };
    transaction.onabort = () => {
      clearTimeout(timer);
      reject(
        new Error('Cannot access encrypted storage key', {
          cause: transaction.error,
        }),
      );
    };
  });
}

export async function getStorageKey(create: boolean): Promise<CryptoKey> {
  if (!globalThis.crypto?.subtle || !globalThis.indexedDB) {
    throw new Error('Encrypted storage is unavailable in this browser');
  }
  const candidate = create
    ? await crypto.subtle.generateKey(
        { name: 'AES-GCM', length: KEY_LENGTH_BITS },
        false,
        ['encrypt', 'decrypt'],
      )
    : undefined;
  const database = await openDatabase();
  try {
    return await readOrCreateKey(database, candidate);
  } finally {
    database.close();
  }
}

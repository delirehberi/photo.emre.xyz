import { getStorageKey } from './storage-key';

const IV_LENGTH_BYTES = 12;
const ENVELOPE_VERSION = 1;

function encode(bytes: Uint8Array): string {
  return btoa(Array.from(bytes, (byte) => String.fromCharCode(byte)).join(''));
}

function decode(value: string): Uint8Array<ArrayBuffer> {
  return Uint8Array.from(atob(value), (character) => character.charCodeAt(0));
}

async function encrypt(value: string, name: string): Promise<string> {
  const key = await getStorageKey(true);
  const iv = crypto.getRandomValues(new Uint8Array(IV_LENGTH_BYTES));
  const ciphertext = await crypto.subtle.encrypt(
    { name: 'AES-GCM', iv, additionalData: new TextEncoder().encode(name) },
    key,
    new TextEncoder().encode(value),
  );
  return JSON.stringify({
    version: ENVELOPE_VERSION,
    iv: encode(iv),
    ciphertext: encode(new Uint8Array(ciphertext)),
  });
}

async function decrypt(value: string, name: string): Promise<string> {
  const envelope: unknown = JSON.parse(value);
  if (
    !envelope ||
    typeof envelope !== 'object' ||
    !('version' in envelope) ||
    envelope.version !== ENVELOPE_VERSION ||
    !('iv' in envelope) ||
    typeof envelope.iv !== 'string' ||
    !('ciphertext' in envelope) ||
    typeof envelope.ciphertext !== 'string'
  )
    throw new Error('Invalid encrypted storage record');
  const key = await getStorageKey(false);
  const plaintext = await crypto.subtle.decrypt(
    {
      name: 'AES-GCM',
      iv: decode(envelope.iv),
      additionalData: new TextEncoder().encode(name),
    },
    key,
    decode(envelope.ciphertext),
  );
  return new TextDecoder().decode(plaintext);
}

export class EncryptedSecretStorage {
  private readonly encryptedName: string;
  private revision = 0;
  private pending: Promise<void> = Promise.resolve();

  constructor(
    private readonly getStorage: () => Storage | null,
    private readonly legacyName: string,
  ) {
    this.encryptedName = `${legacyName}_encrypted`;
  }

  private enqueue<T>(operation: () => Promise<T>): Promise<T> {
    const result = this.pending.then(operation);
    // Keep only completion in the queue, never decrypted secrets. A failed
    // operation must not block retries; its caller still receives the rejection.
    this.pending = result.then(
      () => undefined,
      () => undefined,
    );
    return result;
  }

  private async persist(storage: Storage, value: string, expected: number) {
    const encrypted = await encrypt(value, this.encryptedName);
    if (this.revision !== expected)
      throw new DOMException('Secret storage was cleared', 'AbortError');
    storage.setItem(this.encryptedName, encrypted);
    storage.removeItem(this.legacyName);
  }

  read(): Promise<string | null> {
    const expected = this.revision;
    return this.enqueue(async () => {
      const storage = this.getStorage();
      if (!storage || expected !== this.revision) return null;
      const legacy = storage.getItem(this.legacyName);
      const encrypted = storage.getItem(this.encryptedName);
      // Remove plaintext before any async work, including when encryption
      // fails. Failure requires signing in/reconnecting rather than plaintext fallback.
      storage.removeItem(this.legacyName);
      try {
        if (!encrypted && legacy !== null)
          await this.persist(storage, legacy, expected);
        const value = encrypted
          ? await decrypt(encrypted, this.encryptedName)
          : legacy;
        return expected === this.revision ? value : null;
      } catch (cause) {
        if (expected !== this.revision) return null;
        if (storage.getItem(this.encryptedName) === encrypted)
          storage.removeItem(this.encryptedName);
        throw new Error('Cannot restore saved secret. Please reconnect.', {
          cause,
        });
      }
    });
  }
  write(value: string): Promise<void> {
    const expected = this.revision;
    return this.enqueue(async () => {
      const storage = this.getStorage();
      if (!storage)
        throw new Error('Encrypted storage is unavailable in this browser');
      storage.removeItem(this.legacyName);
      await this.persist(storage, value, expected);
    });
  }
  remove(): void {
    this.revision++;
    const storage = this.getStorage();
    storage?.removeItem(this.legacyName);
    storage?.removeItem(this.encryptedName);
  }
}

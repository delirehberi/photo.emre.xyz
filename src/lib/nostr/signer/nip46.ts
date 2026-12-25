/**
 * NIP-46 Nostr Connect / Bunker Signer
 * photo.emre.xyz
 */

import { SimplePool } from 'nostr-tools/pool';
import { generateSecretKey, getPublicKey, verifyEvent } from 'nostr-tools/pure';
import {
  BunkerSigner,
  parseBunkerInput,
  createNostrConnectURI,
} from 'nostr-tools/nip46';
import { decrypt, getConversationKey } from 'nostr-tools/nip44';
import { bytesToHex } from 'nostr-tools/utils';
import { DEFAULT_RELAYS } from '../config';
import type { EventTemplate, NostrEvent } from '../types';
import type { NostrSigner, NostrSignerType } from './types';

/** Kind 24133: NIP-46 Nostr Connect RPC. */
export const NIP46_CONNECT_KIND = 24133;

/** Default wait for a bunker to answer a nostrconnect:// pairing QR. */
export const NIP46_PAIRING_TIMEOUT_MS = 120_000;

export type Nip46PairingErrorCode = 'timeout' | 'cancelled' | 'wrong_secret';

export class Nip46PairingError extends Error {
  public readonly code: Nip46PairingErrorCode;

  constructor(code: Nip46PairingErrorCode, message: string) {
    super(message);
    this.name = 'Nip46PairingError';
    this.code = code;
  }
}

export interface BunkerConnectionInfo {
  bunkerPubkey: string;
  relays: string[];
  secret: string | null;
  clientSecretKey: Uint8Array;
  clientPubkey: string;
}

export interface Nip46PairingSession {
  uri: string;
  clientSecretKey: Uint8Array;
  clientPubkey: string;
  secret: string;
  relays: string[];
}

export interface Nip46SubscribeCloser {
  close: (reason?: string) => void;
}

export interface Nip46SubscribePool {
  subscribe: (
    relays: string[],
    filter: { kinds: number[]; '#p': string[] },
    params: {
      onevent: (event: NostrEvent) => void;
      onclose?: (reasons: { url: string; reason: string }[]) => void;
    },
  ) => Nip46SubscribeCloser;
  close?: (relays: string[]) => void;
}

export interface Nip46PairingWaitOptions {
  timeoutMs?: number;
  signal?: AbortSignal;
  pool?: Nip46SubscribePool;
}

export interface Nip46PairingWaitResult {
  bunkerPubkey: string;
  pool: Nip46SubscribePool;
}

function toCleanEvent(event: NostrEvent): NostrEvent {
  return {
    id: event.id,
    pubkey: event.pubkey,
    created_at: event.created_at,
    kind: event.kind,
    tags: event.tags,
    content: event.content,
    sig: event.sig,
  };
}

function relaysFromNostrConnectUri(uri: string): string[] {
  try {
    return new URL(uri).searchParams.getAll('relay').filter(Boolean);
  } catch {
    return [];
  }
}

export class Nip46Signer implements NostrSigner {
  public readonly type: NostrSignerType = 'nip46';
  private bunkerSigner: BunkerSigner;
  private connectionInfo: BunkerConnectionInfo;
  private cachedPubkey: string | null = null;

  constructor(
    bunkerSigner: BunkerSigner,
    connectionInfo: BunkerConnectionInfo,
  ) {
    this.bunkerSigner = bunkerSigner;
    this.connectionInfo = connectionInfo;
  }

  /**
   * Initializes a Nip46Signer from a bunker:// connection string or NIP-05 bunker identifier.
   */
  public static async createFromBunkerInput(
    input: string,
    existingClientSecretKey?: Uint8Array,
    customPool?: SimplePool,
  ): Promise<Nip46Signer> {
    const bunkerPointer = await parseBunkerInput(input.trim());
    if (!bunkerPointer || !bunkerPointer.pubkey) {
      throw new Error(
        'Invalid Bunker connection string or unresolvable Bunker profile.',
      );
    }

    const clientSecretKey = existingClientSecretKey || generateSecretKey();
    const clientPubkey = getPublicKey(clientSecretKey);
    const relays =
      bunkerPointer.relays && bunkerPointer.relays.length > 0
        ? bunkerPointer.relays
        : Array.from(DEFAULT_RELAYS);

    const bunkerSigner = BunkerSigner.fromBunker(
      clientSecretKey,
      {
        pubkey: bunkerPointer.pubkey,
        relays,
        secret: bunkerPointer.secret ?? null,
      },
      {
        pool: customPool || new SimplePool(),
      },
    );

    await bunkerSigner.connect();

    return new Nip46Signer(bunkerSigner, {
      bunkerPubkey: bunkerPointer.pubkey,
      relays,
      secret: bunkerPointer.secret || null,
      clientSecretKey,
      clientPubkey,
    });
  }

  /**
   * Generates a nostrconnect:// pairing URI for mobile bunker apps (e.g. Amber) to scan.
   */
  public static createPairingSession(
    relays: string[] = Array.from(DEFAULT_RELAYS),
    existingClientSecretKey?: Uint8Array,
  ): Nip46PairingSession {
    const clientSecretKey = existingClientSecretKey || generateSecretKey();
    const clientPubkey = getPublicKey(clientSecretKey);
    const secret = bytesToHex(generateSecretKey()).slice(0, 16);
    const sessionRelays =
      relays.length > 0 ? relays : Array.from(DEFAULT_RELAYS);

    const uri = createNostrConnectURI({
      clientPubkey,
      relays: sessionRelays,
      secret,
      perms: [
        'sign_event',
        'nip04_encrypt',
        'nip04_decrypt',
        'nip44_encrypt',
        'nip44_decrypt',
      ],
      name: 'photo.emre.xyz',
      url: 'https://photo.emre.xyz',
    });

    return {
      uri,
      clientSecretKey,
      clientPubkey,
      secret,
      relays: sessionRelays,
    };
  }

  /**
   * Subscribes to the pairing relays for kind 24133 events addressed to the
   * session client pubkey. Resolves with the bunker pubkey after the returned
   * secret matches. The subscription starts before this function returns.
   */
  public static waitForPairingResponse(
    session: Nip46PairingSession,
    options: Nip46PairingWaitOptions = {},
  ): Promise<Nip46PairingWaitResult> {
    const timeoutMs = options.timeoutMs ?? NIP46_PAIRING_TIMEOUT_MS;
    const pool = options.pool ?? new SimplePool();
    const relays =
      session.relays.length > 0
        ? session.relays
        : relaysFromNostrConnectUri(session.uri);

    return new Promise<Nip46PairingWaitResult>((resolve, reject) => {
      let settled = false;
      let closer: Nip46SubscribeCloser | undefined;

      const closeSubscription = () => {
        if (!closer) return;
        try {
          closer.close('nip46 pairing settled');
        } catch {
          // Ignore close errors
        }
        closer = undefined;
      };

      const settle = (action: () => void) => {
        if (settled) return;
        settled = true;
        clearTimeout(timer);
        options.signal?.removeEventListener('abort', onAbort);
        closeSubscription();
        action();
      };

      const onAbort = () => {
        settle(() => {
          reject(
            new Nip46PairingError('cancelled', 'NIP-46 pairing was cancelled.'),
          );
        });
      };

      const timer = setTimeout(() => {
        settle(() => {
          reject(
            new Nip46PairingError(
              'timeout',
              'NIP-46 pairing timed out waiting for the bunker.',
            ),
          );
        });
      }, timeoutMs);

      if (options.signal?.aborted) {
        onAbort();
        return;
      }
      options.signal?.addEventListener('abort', onAbort);

      if (relays.length === 0) {
        settle(() => {
          reject(
            new Error('NIP-46 pairing session has no relays to subscribe.'),
          );
        });
        return;
      }

      try {
        const subscription = pool.subscribe(
          relays,
          {
            kinds: [NIP46_CONNECT_KIND],
            '#p': [session.clientPubkey],
          },
          {
            onevent: (event: NostrEvent) => {
              if (settled || !event?.id || !event.pubkey || !event.content) {
                return;
              }

              try {
                if (!verifyEvent(toCleanEvent(event))) {
                  return;
                }
              } catch {
                return;
              }

              let decrypted: string;
              try {
                const conversationKey = getConversationKey(
                  session.clientSecretKey,
                  event.pubkey,
                );
                decrypted = decrypt(event.content, conversationKey);
              } catch {
                return;
              }

              let response: { result?: unknown };
              try {
                response = JSON.parse(decrypted) as { result?: unknown };
              } catch {
                return;
              }

              if (typeof response.result !== 'string') {
                return;
              }

              if (response.result !== session.secret) {
                settle(() => {
                  reject(
                    new Nip46PairingError(
                      'wrong_secret',
                      'NIP-46 pairing secret did not match.',
                    ),
                  );
                });
                return;
              }

              settle(() => {
                resolve({
                  bunkerPubkey: event.pubkey.toLowerCase(),
                  pool,
                });
              });
            },
          },
        );
        closer = subscription;
        if (settled) {
          closeSubscription();
        }
      } catch (err: unknown) {
        const msg = err instanceof Error ? err.message : String(err);
        settle(() => {
          reject(new Error(`Failed to subscribe for NIP-46 pairing: ${msg}`));
        });
      }
    });
  }

  /**
   * Builds a Nip46Signer from a completed nostrconnect:// pairing.
   */
  public static createFromPairedBunker(
    session: Nip46PairingSession,
    bunkerPubkey: string,
    pool?: SimplePool | Nip46SubscribePool,
  ): Nip46Signer {
    const bunkerSigner = BunkerSigner.fromBunker(
      session.clientSecretKey,
      {
        pubkey: bunkerPubkey,
        relays: session.relays,
        secret: session.secret,
      },
      {
        pool: (pool as SimplePool) || new SimplePool(),
      },
    );

    return new Nip46Signer(bunkerSigner, {
      bunkerPubkey,
      relays: session.relays,
      secret: session.secret,
      clientSecretKey: session.clientSecretKey,
      clientPubkey: session.clientPubkey,
    });
  }

  /**
   * Waits for the bunker pairing response, checks the secret, then asks the
   * bunker for the user's public key.
   */
  public static async completePairingSession(
    session: Nip46PairingSession,
    options: Nip46PairingWaitOptions = {},
  ): Promise<Nip46Signer> {
    const ownsPool = !options.pool;
    const pool = options.pool ?? new SimplePool();

    try {
      const { bunkerPubkey } = await Nip46Signer.waitForPairingResponse(
        session,
        { ...options, pool },
      );
      const signer = Nip46Signer.createFromPairedBunker(
        session,
        bunkerPubkey,
        pool,
      );
      await signer.getPublicKey();
      return signer;
    } catch (err) {
      if (ownsPool) {
        try {
          pool.close?.(session.relays);
        } catch {
          // Ignore pool close errors
        }
      }
      throw err;
    }
  }

  public async getPublicKey(): Promise<string> {
    if (this.cachedPubkey) {
      return this.cachedPubkey;
    }

    try {
      const pubkey = await this.bunkerSigner.getPublicKey();
      this.cachedPubkey = pubkey.toLowerCase();
      return this.cachedPubkey;
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : String(err);
      throw new Error(`Failed to retrieve public key from Bunker: ${msg}`);
    }
  }

  public async signEvent(template: EventTemplate): Promise<NostrEvent> {
    try {
      const signedEvent = await this.bunkerSigner.signEvent(template);
      return signedEvent;
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : String(err);
      throw new Error(`Failed to sign event via Bunker: ${msg}`);
    }
  }

  public async nip04Encrypt(
    pubkey: string,
    plaintext: string,
  ): Promise<string> {
    return this.bunkerSigner.nip04Encrypt(pubkey, plaintext);
  }

  public async nip04Decrypt(
    pubkey: string,
    ciphertext: string,
  ): Promise<string> {
    return this.bunkerSigner.nip04Decrypt(pubkey, ciphertext);
  }

  public async nip44Encrypt(
    pubkey: string,
    plaintext: string,
  ): Promise<string> {
    return this.bunkerSigner.nip44Encrypt(pubkey, plaintext);
  }

  public async nip44Decrypt(
    pubkey: string,
    ciphertext: string,
  ): Promise<string> {
    return this.bunkerSigner.nip44Decrypt(pubkey, ciphertext);
  }

  public getConnectionInfo(): BunkerConnectionInfo {
    return this.connectionInfo;
  }

  public close(): void {
    try {
      this.bunkerSigner.close();
    } catch {
      // Ignore close errors
    }
  }
}

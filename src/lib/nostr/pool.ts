/**
 * Nostr Relay Mesh Connection Pool & Multi-Relay Query Engine
 * photo.emre.xyz
 */

import './safe-websocket';
import { SimplePool } from 'nostr-tools/pool';
import type { Filter } from 'nostr-tools/filter';
import { verifyEvent } from 'nostr-tools/pure';
import { DEFAULT_RELAYS, RELAY_TIMEOUTS, resolveReadRelays } from './config';
import type { NostrEvent, QueryOptions } from './types';

/**
 * Copies only the seven standard event fields into a new object for signature
 * verification. nostr-tools caches its verdict on the object under a private
 * symbol, so verifying a relay object directly would trust a pre-set marker
 * that a malicious relay could attach to forged content.
 */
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

/**
 * NIP-01 replaceable events: kinds 0, 3, and 10000–19999.
 * Relays keep only the newest event for each pubkey + kind.
 */
function isReplaceableKind(kind: number): boolean {
  return kind === 0 || kind === 3 || (kind >= 10000 && kind < 20000);
}

/**
 * NIP-01 addressable events: kinds 30000–39999.
 * Relays keep only the newest event for each pubkey + kind + d tag.
 */
function isAddressableKind(kind: number): boolean {
  return kind >= 30000 && kind < 40000;
}

function isEventIdLookup(filter: Filter): boolean {
  return Array.isArray(filter.ids) && filter.ids.length > 0;
}

/**
 * Replaceable and addressable lookups must wait for the newest version.
 * Event ID lookups stay on the fast first-match path.
 */
function shouldCollectNewestEvent(filter: Filter): boolean {
  if (isEventIdLookup(filter)) return false;
  const kinds = filter.kinds;
  if (!kinds || kinds.length === 0) return false;
  return kinds.some(
    (kind) => isReplaceableKind(kind) || isAddressableKind(kind),
  );
}

/**
 * NIP-01 replacement: higher created_at wins; equal timestamps keep the lowest id.
 */
function isNewerReplaceableEvent(
  candidate: NostrEvent,
  current: NostrEvent | null,
): boolean {
  if (!current) return true;
  if (candidate.created_at !== current.created_at) {
    return candidate.created_at > current.created_at;
  }
  return candidate.id < current.id;
}

function isVerifiedEvent(
  event: NostrEvent | null | undefined,
  verifySignatures: boolean,
): event is NostrEvent {
  if (!event || !event.id) return false;
  if (!verifySignatures) return true;
  try {
    return verifyEvent(toCleanEvent(event));
  } catch {
    return false;
  }
}

export class RelayPoolManager {
  private pool: SimplePool;

  constructor(customPool?: SimplePool) {
    this.pool = customPool || new SimplePool();
    this.pool.maxWaitForConnection = 1500;
  }

  /**
   * Access the underlying SimplePool instance.
   */
  public getPool(): SimplePool {
    return this.pool;
  }

  /**
   * Queries the relay mesh in parallel with timeout deduplication.
   * Merges and deduplicates events by event ID across all responding relays.
   * When cache relay is active, queries the aggregated read cache relay.
   *
   * @param relays Target relay URLs (defaults to DEFAULT_RELAYS)
   * @param filter Nostr subscription filter
   * @param options Query configuration options (timeout, signature verification, useCacheRelay)
   * @returns Array of deduplicated, verified NostrEvent objects
   */
  public async queryEvents(
    relays: readonly string[] = DEFAULT_RELAYS,
    filter: Filter,
    options: QueryOptions = {},
  ): Promise<NostrEvent[]> {
    const timeoutMs = options.timeoutMs ?? RELAY_TIMEOUTS.QUERY;
    const verifySignatures = options.verifySignatures ?? true;

    if (!relays || relays.length === 0) {
      return [];
    }

    const relayUrls = resolveReadRelays(relays, options.useCacheRelay);
    if (relayUrls.length === 0) {
      return [];
    }

    return new Promise<NostrEvent[]>((resolve) => {
      const eventMap = new Map<string, NostrEvent>();
      let isSettled = false;
      let closer: { close: (reason?: string) => void } | undefined;

      const cleanupAndResolve = () => {
        if (isSettled) return;
        isSettled = true;
        clearTimeout(timer);
        const closeSub = () => {
          if (closer) {
            try {
              closer.close('query completed or timed out');
            } catch {
              // Ignore close error
            }
          }
        };
        if (closer) {
          closeSub();
        } else {
          queueMicrotask(closeSub);
        }
        resolve(Array.from(eventMap.values()));
      };

      const timer = setTimeout(() => {
        cleanupAndResolve();
      }, timeoutMs);

      try {
        if (typeof this.pool.subscribeEose === 'function') {
          closer = this.pool.subscribeEose(relayUrls, filter, {
            maxWait: timeoutMs,
            onevent: (event: NostrEvent) => {
              if (!event || !event.id) return;
              if (eventMap.has(event.id)) return;

              if (verifySignatures) {
                try {
                  if (!verifyEvent(toCleanEvent(event))) {
                    return;
                  }
                } catch {
                  return;
                }
              }

              eventMap.set(event.id, event);
            },
            onclose: () => {
              cleanupAndResolve();
            },
          });
        } else {
          // Fallback for custom or mock pool implementations
          this.pool
            .querySync(relayUrls, filter)
            .then((rawEvents) => {
              for (const event of rawEvents) {
                if (!event || !event.id || eventMap.has(event.id)) continue;
                if (verifySignatures) {
                  try {
                    if (!verifyEvent(toCleanEvent(event))) continue;
                  } catch {
                    continue;
                  }
                }
                eventMap.set(event.id, event);
              }
              cleanupAndResolve();
            })
            .catch(() => cleanupAndResolve());
        }
      } catch {
        cleanupAndResolve();
      }
    });
  }

  /**
   * Fetches a single event matching the filter from the relay mesh.
   * Event ID lookups resolve on the first valid match. Replaceable and
   * addressable kinds collect until every relay sends EOSE or the timeout
   * passes, then return the newest valid event (NIP-01).
   *
   * @param relays Target relay URLs (defaults to DEFAULT_RELAYS)
   * @param filter Nostr subscription filter
   * @param options Query options
   * @returns The matching NostrEvent or null if not found
   */
  public async queryOne(
    relays: readonly string[] = DEFAULT_RELAYS,
    filter: Filter,
    options: QueryOptions = {},
  ): Promise<NostrEvent | null> {
    const timeoutMs = options.timeoutMs ?? RELAY_TIMEOUTS.QUERY;
    const verifySignatures = options.verifySignatures ?? true;
    const collectNewest = shouldCollectNewestEvent(filter);

    if (!relays || relays.length === 0) {
      return null;
    }

    const relayUrls = resolveReadRelays(relays, options.useCacheRelay);
    if (relayUrls.length === 0) {
      return null;
    }

    return new Promise<NostrEvent | null>((resolve) => {
      let isSettled = false;
      let closer: { close: (reason?: string) => void } | undefined;
      let newest: NostrEvent | null = null;

      const cleanupAndResolve = (ev: NostrEvent | null) => {
        if (isSettled) return;
        isSettled = true;
        clearTimeout(timer);
        const closeSub = () => {
          if (closer) {
            try {
              closer.close('queryOne completed or timed out');
            } catch {
              // Ignore close error
            }
          }
        };
        if (closer) {
          closeSub();
        } else {
          queueMicrotask(closeSub);
        }
        resolve(ev);
      };

      const considerEvent = (event: NostrEvent) => {
        if (!isVerifiedEvent(event, verifySignatures)) return;
        if (!collectNewest) {
          cleanupAndResolve(event);
          return;
        }
        if (isNewerReplaceableEvent(event, newest)) {
          newest = event;
        }
      };

      const timer = setTimeout(() => {
        cleanupAndResolve(collectNewest ? newest : null);
      }, timeoutMs);

      try {
        if (collectNewest && typeof this.pool.subscribeEose === 'function') {
          closer = this.pool.subscribeEose(relayUrls, filter, {
            maxWait: timeoutMs,
            onevent: (event: NostrEvent) => {
              considerEvent(event);
            },
            onclose: () => cleanupAndResolve(newest),
          });
        } else if (typeof this.pool.subscribe === 'function') {
          closer = this.pool.subscribe(relayUrls, filter, {
            maxWait: timeoutMs,
            onevent: (event: NostrEvent) => {
              considerEvent(event);
            },
            onclose: () => cleanupAndResolve(collectNewest ? newest : null),
          });
        } else if (typeof this.pool.get === 'function') {
          // Fallback for custom or mock pool implementations
          this.pool
            .get(relayUrls, filter)
            .then((ev) => {
              if (isVerifiedEvent(ev, verifySignatures)) {
                cleanupAndResolve(ev);
              } else {
                cleanupAndResolve(null);
              }
            })
            .catch(() => cleanupAndResolve(null));
        } else if (typeof this.pool.querySync === 'function') {
          this.pool
            .querySync(relayUrls, filter)
            .then((rawEvents) => {
              for (const event of rawEvents) {
                considerEvent(event);
              }
              cleanupAndResolve(collectNewest ? newest : null);
            })
            .catch(() => cleanupAndResolve(collectNewest ? newest : null));
        } else {
          cleanupAndResolve(null);
        }
      } catch {
        cleanupAndResolve(collectNewest ? newest : null);
      }
    });
  }

  /**
   * Broadcasts a signed event concurrently across the configured relay mesh.
   * Tracks successes and failures per relay with a timeout threshold.
   *
   * @param event Signed Nostr event
   * @param relays Target relay URLs (defaults to DEFAULT_RELAYS)
   * @param timeoutMs Timeout in milliseconds for publishing acknowledgements
   */
  public async publishEvent(
    event: NostrEvent,
    relays: readonly string[] = DEFAULT_RELAYS,
    timeoutMs = RELAY_TIMEOUTS.PUBLISH,
  ): Promise<{ successfulRelays: string[]; failedRelays: string[] }> {
    const relayUrls = Array.from(relays);
    if (relayUrls.length === 0) {
      return { successfulRelays: [], failedRelays: [] };
    }

    const successfulRelays: string[] = [];
    const failedRelays: string[] = [];

    const publishPromises = this.pool.publish(relayUrls, event);

    // Each publish promise resolves or rejects per relay
    const settled = await Promise.allSettled(
      publishPromises.map(async (p, idx) => {
        const relay = relayUrls[idx] || `relay-${idx}`;
        const timeout = new Promise<never>((_, reject) =>
          setTimeout(() => reject(new Error('Publish timeout')), timeoutMs),
        );
        await Promise.race([p, timeout]);
        return relay;
      }),
    );

    settled.forEach((result, idx) => {
      const relay = relayUrls[idx] || `relay-${idx}`;
      if (result.status === 'fulfilled') {
        successfulRelays.push(relay);
      } else {
        failedRelays.push(relay);
      }
    });

    return { successfulRelays, failedRelays };
  }

  /**
   * Closes all active connections and cleans up the pool.
   */
  public close(relays: readonly string[] = DEFAULT_RELAYS): void {
    try {
      const readUrls = resolveReadRelays(relays);
      const allUrls = Array.from(new Set([...relays, ...readUrls]));
      this.pool.close(allUrls);
    } catch {
      // Ignore errors on pool close
    }
  }

  /**
   * Destroys the pool completely.
   */
  public destroy(): void {
    try {
      this.pool.destroy();
    } catch {
      // Ignore errors on pool destroy
    }
  }
}

/**
 * One shared pool in the browser. The server gets a new pool per call: Workers
 * ties a socket to the request that opened it, so a later request that reuses
 * it gets no answer and no error.
 */
let sharedRelayPool: RelayPoolManager | null = null;

export function getSharedRelayPool(): RelayPoolManager {
  if (typeof window === 'undefined') return new RelayPoolManager();
  sharedRelayPool ??= new RelayPoolManager();
  return sharedRelayPool;
}

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  fetchPlatformStats,
  probeMediaEndpoint,
  probeRelay,
} from '../../src/components/admin/AdminPage';

const RELAY_URL = 'wss://relay.example.test';
const TIMEOUT_MS = 1000;

class FakeWebSocket {
  static readonly CONNECTING = 0;
  static readonly OPEN = 1;
  static readonly CLOSING = 2;
  static readonly CLOSED = 3;
  static instances: FakeWebSocket[] = [];

  readyState = FakeWebSocket.CONNECTING;
  onopen: (() => void) | null = null;
  onerror: (() => void) | null = null;
  onclose: (() => void) | null = null;
  closed = false;

  constructor(public readonly url: string) {
    FakeWebSocket.instances.push(this);
  }

  close(): void {
    this.closed = true;
    this.readyState = FakeWebSocket.CLOSED;
  }
}

const fetchMock = vi.fn<typeof fetch>();

beforeEach(() => {
  FakeWebSocket.instances = [];
  fetchMock.mockReset();
  vi.stubGlobal('fetch', fetchMock);
  vi.stubGlobal('WebSocket', FakeWebSocket);
});

afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

function jsonResponse(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json' },
  });
}

describe('fetchPlatformStats', () => {
  it('returns the organizer, album and photo counts from /stats', async () => {
    fetchMock.mockResolvedValueOnce(
      jsonResponse({
        status: 'ok',
        stats: {
          totalAlbums: 12,
          curatedAlbums: 3,
          totalPhotos: 256,
          totalOrganizers: 3,
          latestEventTimestamp: null,
          latestEventDate: null,
        },
      }),
    );

    const stats = await fetchPlatformStats(new AbortController().signal);

    expect(fetchMock.mock.calls[0]?.[0]).toBe('/stats');
    expect(stats).toEqual({
      totalOrganizers: 3,
      totalAlbums: 12,
      totalPhotos: 256,
    });
  });

  it('rejects when /stats responds with an HTTP error', async () => {
    fetchMock.mockResolvedValueOnce(new Response(null, { status: 500 }));

    await expect(
      fetchPlatformStats(new AbortController().signal),
    ).rejects.toThrow('500');
  });

  it('rejects when the payload is missing the counts', async () => {
    fetchMock.mockResolvedValueOnce(jsonResponse({ status: 'ok' }));

    await expect(
      fetchPlatformStats(new AbortController().signal),
    ).rejects.toThrow('unexpected payload');
  });
});

describe('probeRelay', () => {
  it('reports online with the measured handshake latency and closes the socket', async () => {
    const probing = probeRelay(RELAY_URL, TIMEOUT_MS);
    const socket = FakeWebSocket.instances[0];
    if (!socket) throw new Error('expected a WebSocket to be opened');
    expect(socket.url).toBe(RELAY_URL);

    socket.readyState = FakeWebSocket.OPEN;
    socket.onopen?.();

    const probe = await probing;
    expect(probe.online).toBe(true);
    expect(probe.latencyMs).toBeGreaterThanOrEqual(0);
    expect(socket.closed).toBe(true);
  });

  it('reports offline when the connection errors', async () => {
    const probing = probeRelay(RELAY_URL, TIMEOUT_MS);
    FakeWebSocket.instances[0]?.onerror?.();

    await expect(probing).resolves.toEqual({ online: false, latencyMs: null });
  });

  it('reports offline when the relay never answers within the timeout', async () => {
    vi.useFakeTimers();
    const probing = probeRelay(RELAY_URL, TIMEOUT_MS);

    await vi.advanceTimersByTimeAsync(TIMEOUT_MS);

    await expect(probing).resolves.toEqual({ online: false, latencyMs: null });
    expect(FakeWebSocket.instances[0]?.closed).toBe(true);
  });
});

describe('probeMediaEndpoint', () => {
  it('reports reachable when the no-cors request completes', async () => {
    fetchMock.mockResolvedValueOnce(new Response(null, { status: 200 }));

    const probe = await probeMediaEndpoint(new AbortController().signal);

    expect(probe.online).toBe(true);
    expect(probe.latencyMs).toBeGreaterThanOrEqual(0);
  });

  it('reports unreachable when the network request fails', async () => {
    fetchMock.mockRejectedValueOnce(new TypeError('Failed to fetch'));

    await expect(
      probeMediaEndpoint(new AbortController().signal),
    ).resolves.toEqual({ online: false, latencyMs: null });
  });
});

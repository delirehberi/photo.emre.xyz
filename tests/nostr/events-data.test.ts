import { describe, it, expect, vi, beforeEach } from 'vitest';
import {
  generateSecretKey,
  getPublicKey,
  finalizeEvent,
} from 'nostr-tools/pure';
import {
  fetchEventAlbums,
  fetchOlderEventAlbums,
  fetchOrgWithEvents,
} from '../../src/lib/nostr/events-data';
import * as poolModule from '../../src/lib/nostr/pool';
import { NOSTR_KINDS } from '../../src/lib/nostr/config';
import type { NostrEvent } from '../../src/lib/nostr/types';

describe('events-data production data fetcher', () => {
  const secretKey = generateSecretKey();
  const pubkey = getPublicKey(secretKey);

  beforeEach(() => {
    vi.restoreAllMocks();
  });

  it('returns an empty array when no events are published on relays (no seed/demo content)', async () => {
    const mockPool = {
      queryEvents: vi.fn().mockResolvedValue([]),
      queryOne: vi.fn().mockResolvedValue(null),
    };
    vi.spyOn(poolModule, 'getSharedRelayPool').mockReturnValue(
      mockPool as unknown as ReturnType<typeof poolModule.getSharedRelayPool>,
    );

    const albums = await fetchEventAlbums();
    expect(albums).toEqual([]);
    expect(albums).toHaveLength(0);
  });

  it('fetches real event albums, calculates photo counts, and resolves author profile without demo content', async () => {
    const albumEvent: NostrEvent = finalizeEvent(
      {
        kind: NOSTR_KINDS.EVENT_ALBUM,
        created_at: 1770000000,
        tags: [
          ['d', 'production-event-2026'],
          ['title', 'Real Production Event'],
          ['summary', 'Official event album on Nostr network'],
          ['t', 'event-album'],
          ['location', 'Istanbul, TR'],
          ['start', '1770000000'],
        ],
        content: '',
      },
      secretKey,
    );

    const coord = `${NOSTR_KINDS.EVENT_ALBUM}:${pubkey}:production-event-2026`;

    // 2 photo events referencing this album coordinate
    const photo1: NostrEvent = finalizeEvent(
      {
        kind: NOSTR_KINDS.PHOTO_METADATA,
        created_at: 1770000100,
        tags: [
          ['url', 'https://media.emre.xyz/img1.jpg'],
          [
            'x',
            'e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855',
          ],
          ['dim', '1920x1080'],
          ['m', 'image/jpeg'],
          ['a', coord],
        ],
        content: 'Photo 1',
      },
      secretKey,
    );

    const photo2: NostrEvent = finalizeEvent(
      {
        kind: NOSTR_KINDS.PHOTO_METADATA,
        created_at: 1770000200,
        tags: [
          ['url', 'https://media.emre.xyz/img2.jpg'],
          [
            'x',
            'a3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b866',
          ],
          ['dim', '1080x1920'],
          ['m', 'image/jpeg'],
          ['a', coord],
        ],
        content: 'Photo 2',
      },
      secretKey,
    );

    // Kind 0 profile event for author
    const profileEvent: NostrEvent = finalizeEvent(
      {
        kind: NOSTR_KINDS.METADATA,
        created_at: 1770000000,
        tags: [],
        content: JSON.stringify({
          name: 'prodorg',
          display_name: 'Production Organization',
          about: 'Live community organization on Nostr',
          nip05: 'org@emre.xyz',
        }),
      },
      secretKey,
    );

    const mockPool = {
      queryEvents: vi.fn().mockImplementation((_relays, filter) => {
        if (filter.kinds?.includes(NOSTR_KINDS.EVENT_ALBUM)) {
          return Promise.resolve([albumEvent]);
        }
        if (filter.kinds?.includes(NOSTR_KINDS.PHOTO_METADATA)) {
          return Promise.resolve([photo1, photo2]);
        }
        if (filter.kinds?.includes(NOSTR_KINDS.METADATA)) {
          return Promise.resolve([profileEvent]);
        }
        return Promise.resolve([]);
      }),
      queryOne: vi.fn().mockResolvedValue(null),
    };
    vi.spyOn(poolModule, 'getSharedRelayPool').mockReturnValue(
      mockPool as unknown as ReturnType<typeof poolModule.getSharedRelayPool>,
    );

    const results = await fetchEventAlbums();

    expect(results).toHaveLength(1);
    expect(results[0].album.dTag).toBe('production-event-2026');
    expect(results[0].album.title).toBe('Real Production Event');
    expect(results[0].photoCount).toBe(2);
    expect(results[0].org?.displayName).toBe('Production Organization');
    expect(results[0].org?.nip05).toBe('org@emre.xyz');

    // Ensure no demo seed titles or tags exist in results
    const titles = results.map((r) => r.album.title);
    expect(titles).not.toContain('Nostr Berlin Hackathon 2026');
    expect(titles).not.toContain('Bitcoin Lightning Zirvesi İstanbul');
    expect(titles).not.toContain('Özgür Üreticiler ve Fotoğrafçılar Kampı');
  });

  it('fetchOrgWithEvents returns only real events without mock seed albums', async () => {
    const albumEvent: NostrEvent = finalizeEvent(
      {
        kind: NOSTR_KINDS.EVENT_ALBUM,
        created_at: 1770000500,
        tags: [
          ['d', 'community-meetup'],
          ['title', 'Community Meetup 2026'],
          ['summary', 'Live gathering'],
          ['t', 'event-album'],
        ],
        content: '',
      },
      secretKey,
    );

    const profileEvent: NostrEvent = finalizeEvent(
      {
        kind: NOSTR_KINDS.METADATA,
        created_at: 1770000000,
        tags: [],
        content: JSON.stringify({
          name: 'live-group',
          display_name: 'Live Group',
        }),
      },
      secretKey,
    );

    const mockPool = {
      queryOne: vi.fn().mockResolvedValue(profileEvent),
      queryEvents: vi.fn().mockResolvedValue([albumEvent]),
    };
    vi.spyOn(poolModule, 'getSharedRelayPool').mockReturnValue(
      mockPool as unknown as ReturnType<typeof poolModule.getSharedRelayPool>,
    );

    const data = await fetchOrgWithEvents(pubkey);

    expect(data.org.displayName).toBe('Live Group');
    expect(data.events).toHaveLength(1);
    expect(data.events[0].dTag).toBe('community-meetup');

    // Verify no demo seed events are appended
    const dTags = data.events.map((e) => e.dTag);
    expect(dTags).not.toContain('berlin-hackathon-2026');
    expect(dTags).not.toContain('lightning-summit-istanbul');
    expect(dTags).not.toContain('sovereign-creators-camp');
  });

  it('gracefully handles relay errors and returns an empty array', async () => {
    const mockPool = {
      queryEvents: vi
        .fn()
        .mockRejectedValue(new Error('Relay connection failed')),
      queryOne: vi.fn().mockRejectedValue(new Error('Relay connection failed')),
    };
    vi.spyOn(poolModule, 'getSharedRelayPool').mockReturnValue(
      mockPool as unknown as ReturnType<typeof poolModule.getSharedRelayPool>,
    );

    const albums = await fetchEventAlbums();
    expect(albums).toEqual([]);
  });

  describe('newest addressable version wins regardless of relay order', () => {
    const dTag = 'newest-version-event';
    const oldCreatedAt = 1770000500;
    const newCreatedAt = 1770000900;

    const buildAlbumVersion = (createdAt: number, title: string): NostrEvent =>
      finalizeEvent(
        {
          kind: NOSTR_KINDS.EVENT_ALBUM,
          created_at: createdAt,
          tags: [
            ['d', dTag],
            ['title', title],
            ['summary', 'Versioned album'],
            ['t', 'event-album'],
          ],
          content: '',
        },
        secretKey,
      );

    const oldVersion = buildAlbumVersion(oldCreatedAt, 'Old title');
    const newVersion = buildAlbumVersion(newCreatedAt, 'New title');
    const orderings: Array<[string, NostrEvent[]]> = [
      ['old before new', [oldVersion, newVersion]],
      ['new before old', [newVersion, oldVersion]],
    ];

    const profileEvent: NostrEvent = finalizeEvent(
      {
        kind: NOSTR_KINDS.METADATA,
        created_at: 1770000000,
        tags: [],
        content: JSON.stringify({ name: 'versioned-org' }),
      },
      secretKey,
    );

    const mockPoolWith = (
      queryEvents: ReturnType<typeof vi.fn>,
      queryOne: ReturnType<typeof vi.fn> = vi.fn().mockResolvedValue(null),
    ) => {
      vi.spyOn(poolModule, 'getSharedRelayPool').mockReturnValue({
        queryEvents,
        queryOne,
      } as unknown as ReturnType<typeof poolModule.getSharedRelayPool>);
    };

    it.each(orderings)(
      'fetchOrgWithEvents returns the newest version (%s)',
      async (_label, relayOrder) => {
        mockPoolWith(vi.fn().mockResolvedValue(relayOrder));

        const data = await fetchOrgWithEvents(pubkey);

        expect(data.events).toHaveLength(1);
        expect(data.events[0].title).toBe('New title');
        expect(data.events[0].createdAt).toBe(newCreatedAt);
      },
    );

    it.each(orderings)(
      'fetchEventAlbums returns the newest legacy album version (%s)',
      async (_label, relayOrder) => {
        mockPoolWith(
          vi.fn().mockImplementation((_relays, filter) => {
            if (filter['#t']) return Promise.resolve(relayOrder);
            return Promise.resolve([]);
          }),
        );

        const albums = await fetchEventAlbums();

        expect(albums).toHaveLength(1);
        expect(albums[0].album.title).toBe('New title');
        expect(albums[0].album.createdAt).toBe(newCreatedAt);
      },
    );

    it.each(orderings)(
      'fetchEventAlbums resolves the newest version referenced by a calendar list (%s)',
      async (_label, relayOrder) => {
        const coordinate = `${NOSTR_KINDS.EVENT_ALBUM}:${pubkey}:${dTag}`;
        const calendarList: NostrEvent = finalizeEvent(
          {
            kind: NOSTR_KINDS.CALENDAR_LIST,
            created_at: 1770000000,
            tags: [
              ['d', '2026-12'],
              ['a', coordinate],
            ],
            content: '',
          },
          secretKey,
        );

        mockPoolWith(
          vi.fn().mockImplementation((_relays, filter) => {
            if (filter.kinds?.includes(NOSTR_KINDS.CALENDAR_LIST)) {
              return Promise.resolve([calendarList]);
            }
            if (
              filter.authors &&
              filter.kinds?.includes(NOSTR_KINDS.EVENT_ALBUM)
            ) {
              return Promise.resolve(relayOrder);
            }
            return Promise.resolve([]);
          }),
          vi.fn().mockResolvedValue(profileEvent),
        );

        const albums = await fetchEventAlbums();

        expect(albums).toHaveLength(1);
        expect(albums[0].album.title).toBe('New title');
      },
    );

    it('breaks equal created_at ties by keeping the lowest event id', async () => {
      const tieA = buildAlbumVersion(newCreatedAt, 'Tie A');
      const tieB = buildAlbumVersion(newCreatedAt, 'Tie B');
      const expectedTitle = tieA.id < tieB.id ? 'Tie A' : 'Tie B';

      for (const relayOrder of [
        [tieA, tieB],
        [tieB, tieA],
      ]) {
        mockPoolWith(vi.fn().mockResolvedValue(relayOrder));

        const data = await fetchOrgWithEvents(pubkey);

        expect(data.events[0].title).toBe(expectedTitle);
      }
    });
  });

  describe('org profiles include both date-based and time-based albums', () => {
    const springStartSeconds = Date.UTC(2026, 2, 1) / 1000;
    const summerStartSeconds = Date.UTC(2026, 5, 1, 18) / 1000;

    const dateAlbum: NostrEvent = finalizeEvent(
      {
        kind: NOSTR_KINDS.EVENT_ALBUM,
        created_at: 1770000500,
        tags: [
          ['d', 'spring-meetup'],
          ['title', 'Spring meetup'],
          ['start', '2026-03-01'],
          ['t', 'event-album'],
        ],
        content: '',
      },
      secretKey,
    );

    const timeAlbum: NostrEvent = finalizeEvent(
      {
        kind: NOSTR_KINDS.CALENDAR_EVENT_TIME,
        created_at: 1770000600,
        tags: [
          ['d', 'summer-gala'],
          ['title', 'Summer gala'],
          ['start', String(summerStartSeconds)],
          ['t', 'event-album'],
        ],
        content: '',
      },
      secretKey,
    );

    const profileEvent: NostrEvent = finalizeEvent(
      {
        kind: NOSTR_KINDS.METADATA,
        created_at: 1770000000,
        tags: [],
        content: JSON.stringify({ name: 'mixed-org' }),
      },
      secretKey,
    );

    it.each([
      ['date first', [dateAlbum, timeAlbum]],
      ['time first', [timeAlbum, dateAlbum]],
    ])(
      'returns both kinds sorted by start time, newest first (%s)',
      async (_label, relayOrder) => {
        vi.spyOn(poolModule, 'getSharedRelayPool').mockReturnValue({
          queryEvents: vi
            .fn()
            .mockImplementation((_relays, filter) =>
              Promise.resolve(
                relayOrder.filter((event) => filter.kinds.includes(event.kind)),
              ),
            ),
          queryOne: vi.fn().mockResolvedValue(profileEvent),
        } as unknown as ReturnType<typeof poolModule.getSharedRelayPool>);

        const data = await fetchOrgWithEvents(pubkey);

        expect(data.events.map((event) => event.dTag)).toEqual([
          'summer-gala',
          'spring-meetup',
        ]);
        expect(data.events[0].startDate).toBe(summerStartSeconds);
        expect(data.events[1].startDate).toBe(springStartSeconds);
      },
    );
  });

  describe('older event album pages', () => {
    interface RelayFilter {
      kinds?: number[];
      authors?: string[];
      '#d'?: string[];
      '#t'?: string[];
    }

    const curatorSecretKey = generateSecretKey();
    const curatorPubkey = getPublicKey(curatorSecretKey);

    const tagValue = (event: NostrEvent, name: string): string =>
      event.tags.find((tag) => tag[0] === name)?.[1] ?? '';

    const buildCalendarList = (
      monthDTag: string,
      albumDTags: string[],
    ): NostrEvent =>
      finalizeEvent(
        {
          kind: NOSTR_KINDS.CALENDAR_LIST,
          created_at: 1770000000,
          tags: [
            ['d', monthDTag],
            ...albumDTags.map((albumDTag) => [
              'a',
              `${NOSTR_KINDS.EVENT_ALBUM}:${curatorPubkey}:${albumDTag}`,
            ]),
          ],
          content: '',
        },
        curatorSecretKey,
      );

    // Deliberately carries no 'event-album' tag: only a calendar list references it.
    const buildUntaggedAlbum = (albumDTag: string): NostrEvent =>
      finalizeEvent(
        {
          kind: NOSTR_KINDS.EVENT_ALBUM,
          created_at: 1770000000,
          tags: [
            ['d', albumDTag],
            ['title', `Album ${albumDTag}`],
            ['summary', 'Curated gathering'],
            ['start', '1750000000'],
          ],
          content: '',
        },
        curatorSecretKey,
      );

    const mockRelayWith = (
      calendarLists: NostrEvent[],
      albums: NostrEvent[],
    ) => {
      const queryEvents = vi.fn(
        (_relays: string[], filter: RelayFilter): Promise<NostrEvent[]> => {
          if (filter['#t']) {
            return Promise.resolve([]);
          }
          if (filter.kinds?.includes(NOSTR_KINDS.CALENDAR_LIST)) {
            return Promise.resolve(
              calendarLists.filter((list) =>
                filter['#d']?.includes(tagValue(list, 'd')),
              ),
            );
          }
          if (filter.kinds?.includes(NOSTR_KINDS.EVENT_ALBUM)) {
            return Promise.resolve(
              albums.filter((album) =>
                filter['#d']?.includes(tagValue(album, 'd')),
              ),
            );
          }
          return Promise.resolve([]);
        },
      );
      vi.spyOn(poolModule, 'getSharedRelayPool').mockReturnValue({
        queryEvents,
        queryOne: vi.fn().mockResolvedValue(null),
      } as unknown as ReturnType<typeof poolModule.getSharedRelayPool>);
      return queryEvents;
    };

    it('queries only the three months before the cursor, across a year boundary', async () => {
      const queryEvents = mockRelayWith([], []);

      const page = await fetchOlderEventAlbums('events-2026-02');

      expect(page).toEqual({
        albums: [],
        nextBeforeMonthDTag: 'events-2025-11',
      });
      const calendarCall = queryEvents.mock.calls.find(([, filter]) =>
        filter.kinds?.includes(NOSTR_KINDS.CALENDAR_LIST),
      );
      expect(calendarCall?.[1]['#d']).toEqual([
        'events-2026-01',
        'events-2025-12',
        'events-2025-11',
      ]);
      expect(queryEvents.mock.calls.some(([, filter]) => filter['#t'])).toBe(
        false,
      );
    });

    it('reaches a six-month-old album without the event-album tag by following the cursor', async () => {
      const autumnList = buildCalendarList('events-2026-11', ['autumn-meetup']);
      const springList = buildCalendarList('events-2026-06', ['spring-gala']);
      mockRelayWith(
        [autumnList, springList],
        [
          buildUntaggedAlbum('autumn-meetup'),
          buildUntaggedAlbum('spring-gala'),
        ],
      );

      const firstPage = await fetchOlderEventAlbums('events-2026-12');
      expect(firstPage?.albums.map((item) => item.album.dTag)).toEqual([
        'autumn-meetup',
      ]);

      const secondPage = await fetchOlderEventAlbums(
        firstPage?.nextBeforeMonthDTag ?? '',
      );
      const springItem = secondPage?.albums.find(
        (item) => item.album.dTag === 'spring-gala',
      );
      expect(springItem).toBeDefined();
      expect(springItem?.album.tags).not.toContain('event-album');
    });

    it.each([
      '',
      'latest',
      'events-2026-00',
      'events-2026-13',
      'events-2026-1',
    ])(
      'rejects the invalid cursor %j without querying relays',
      async (cursor) => {
        const queryEvents = mockRelayWith([], []);

        await expect(fetchOlderEventAlbums(cursor)).resolves.toBeNull();
        expect(queryEvents).not.toHaveBeenCalled();
      },
    );
  });
});

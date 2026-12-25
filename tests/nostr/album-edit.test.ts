import { describe, it, expect } from 'vitest';
import {
  albumVersionChanged,
  createUpdatedEventAlbumTemplate,
  datetimeLocalToUnixSeconds,
  formatAlbumDateTagValue,
  isAlbumOwner,
  parseEventAlbum,
  unixSecondsToDatetimeLocal,
} from '../../src/lib/nostr/schemas/album';
import type { NostrEvent } from '../../src/lib/nostr/types';

const OWNER =
  '32e1827635450ebb3c5a7d12c1f8e7b2b514439ac10a67eef3d9fd9c5c68e245';
const OTHER =
  'aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa';

function albumEvent(overrides: Partial<NostrEvent> = {}): NostrEvent {
  return {
    id: 'album-v1',
    pubkey: OWNER,
    kind: 31922,
    created_at: 1700000000,
    tags: [
      ['d', 'berlin-hackathon'],
      ['title', 'Berlin Hackathon'],
      ['summary', 'Photos from Berlin'],
      ['image', 'https://media.emre.xyz/cover.jpg'],
      ['start', '1710000000'],
      ['end', '1710100000'],
      ['location', 'Berlin, Germany'],
      ['t', 'nostr'],
      ['t', 'hackathon'],
      ['a', '31923:somepubkey:sourcedtag', '', 'source'],
      [
        'e',
        'bbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbb',
        '',
        'source',
      ],
      ['r', 'https://example.com/event'],
    ],
    content: 'Long description of event',
    sig: 'sig',
    ...overrides,
  };
}

describe('album edit helpers', () => {
  it('allows only the album owner pubkey', () => {
    expect(isAlbumOwner(OWNER, OWNER)).toBe(true);
    expect(isAlbumOwner(OWNER, OWNER.toUpperCase())).toBe(true);
    expect(isAlbumOwner(OWNER, OTHER)).toBe(false);
    expect(isAlbumOwner(OWNER, null)).toBe(false);
  });

  it('detects a concurrent album version change', () => {
    expect(albumVersionChanged('album-v1', 'album-v2')).toBe(true);
    expect(albumVersionChanged('album-v1', 'album-v1')).toBe(false);
    expect(albumVersionChanged('album-v1', null)).toBe(false);
  });

  it('republishes with the same kind and d tag and keeps unknown tags', () => {
    const existing = albumEvent();
    const template = createUpdatedEventAlbumTemplate(existing, {
      title: 'Berlin Hackathon Updated',
      summary: 'New summary',
      description: 'Updated description',
      coverImage: 'https://media.emre.xyz/new-cover.jpg',
      startDate: 1710003600,
      endDate: 1710103600,
      location: 'Kreuzberg, Berlin',
    });

    expect(template.kind).toBe(31922);
    expect(template.tags).toContainEqual(['d', 'berlin-hackathon']);
    expect(template.tags).toContainEqual(['title', 'Berlin Hackathon Updated']);
    expect(template.tags).toContainEqual(['summary', 'New summary']);
    expect(template.tags).toContainEqual([
      'image',
      'https://media.emre.xyz/new-cover.jpg',
    ]);
    expect(template.tags).toContainEqual(['location', 'Kreuzberg, Berlin']);
    expect(template.content).toBe('Updated description');

    expect(template.tags).toContainEqual(['t', 'nostr']);
    expect(template.tags).toContainEqual(['t', 'hackathon']);
    expect(template.tags).toContainEqual([
      'a',
      '31923:somepubkey:sourcedtag',
      '',
      'source',
    ]);
    expect(template.tags).toContainEqual([
      'e',
      'bbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbb',
      '',
      'source',
    ]);
    expect(template.tags).toContainEqual(['r', 'https://example.com/event']);

    const parsed = parseEventAlbum({
      ...existing,
      ...template,
      id: 'album-v2',
      pubkey: OWNER,
      sig: 'sig',
    });
    expect(parsed.dTag).toBe('berlin-hackathon');
    expect(parsed.title).toBe('Berlin Hackathon Updated');
    expect(parsed.coverImage).toBe('https://media.emre.xyz/new-cover.jpg');
  });

  it('keeps Kind 31923 and date-only Kind 31922 start tags', () => {
    const timeBased = albumEvent({
      kind: 31923,
      tags: [
        ['d', 'booking-1'],
        ['title', 'Meetup'],
        ['summary', 'Speaking club'],
        ['start', '1789399000'],
        ['client', 'pho'],
      ],
    });
    const timeTemplate = createUpdatedEventAlbumTemplate(timeBased, {
      title: 'Meetup Updated',
      summary: 'Speaking club',
      startDate: 1789399000,
    });
    expect(timeTemplate.kind).toBe(31923);
    expect(timeTemplate.tags).toContainEqual(['d', 'booking-1']);
    expect(timeTemplate.tags).toContainEqual(['start', '1789399000']);
    expect(timeTemplate.tags).toContainEqual(['client', 'pho']);

    const dateBased = albumEvent({
      tags: [
        ['d', 'date-album'],
        ['title', 'Date Album'],
        ['summary', 'All day'],
        ['start', '2026-03-01'],
        ['end', '2026-03-02'],
      ],
    });
    const dateTemplate = createUpdatedEventAlbumTemplate(
      dateBased,
      {
        title: 'Date Album',
        summary: 'All day',
        startDate: datetimeLocalToUnixSeconds('2026-03-01T10:00'),
        endDate: datetimeLocalToUnixSeconds('2026-03-02T18:00'),
      },
      { startDateLocal: '2026-03-01T10:00', endDateLocal: '2026-03-02T18:00' },
    );
    expect(dateTemplate.tags).toContainEqual(['start', '2026-03-01']);
    expect(dateTemplate.tags).toContainEqual(['end', '2026-03-02']);
  });

  it('round-trips datetime-local values and date tag formatting', () => {
    const local = unixSecondsToDatetimeLocal(1710000000);
    expect(local).toMatch(/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/);
    expect(datetimeLocalToUnixSeconds(local)).toBe(1710000000);
    expect(formatAlbumDateTagValue(1710000000, '1710000000')).toBe(
      '1710000000',
    );
    expect(
      formatAlbumDateTagValue(1710000000, '2026-03-01', '2026-03-04T09:30'),
    ).toBe('2026-03-04');
  });
});

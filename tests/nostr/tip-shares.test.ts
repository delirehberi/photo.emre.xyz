import { describe, it, expect } from 'vitest';
import {
  createPhotoEventTemplate,
  createPictureEventTemplate,
  extractPhotosFromEvent,
} from '../../src/lib/nostr/schemas/photo';
import {
  createPhotoCreditTags,
  parsePhotoCredit,
} from '../../src/lib/nostr/tip-shares';
import type {
  EventTemplate,
  NostrEvent,
  PhotoCredit,
} from '../../src/lib/nostr/types';

const PUBKEY =
  '32e1827635450ebb3c5a7d12c1f8e7b2b514439ac10a67eef3d9fd9c5c68e245';
const SHA256 =
  'e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855';
const COORDINATE = `31922:${PUBKEY}:album`;
const PHOTO = {
  url: 'https://media.emre.xyz/one.jpg',
  sha256: SHA256,
  dimensions: { width: 800, height: 600 },
};

const SHARES: PhotoCredit = {
  kind: 'shares',
  photographerIsFirst: true,
  shares: [
    { type: 'lightning', address: 'ada@example.com', name: 'Ada', weight: 70 },
    { type: 'nostr', pubkey: PUBKEY, relay: 'wss://purplepag.es', weight: 30 },
  ],
};

const TEMPLATES: Array<[string, (credit?: PhotoCredit) => EventTemplate]> = [
  [
    'Kind 20',
    (credit) =>
      createPictureEventTemplate({
        albumCoordinate: COORDINATE,
        items: [PHOTO],
        credit,
      }),
  ],
  [
    'Kind 1063',
    (credit) =>
      createPhotoEventTemplate({
        ...PHOTO,
        albumCoordinate: COORDINATE,
        credit,
      }),
  ],
];

function sign(template: EventTemplate): NostrEvent {
  return { ...template, id: 'a'.repeat(64), pubkey: PUBKEY, sig: 'sig' };
}

describe.each(TEMPLATES)('photo credit on %s', (_kind, build) => {
  it('round-trips both share tag types in order', () => {
    const template = build(SHARES);

    expect(template.tags).toContainEqual([
      'lnsplit',
      'ada@example.com',
      '70',
      'Ada',
    ]);
    expect(template.tags).toContainEqual([
      'zap',
      PUBKEY,
      'wss://purplepag.es',
      '30',
    ]);
    expect(extractPhotosFromEvent(sign(template))[0].credit).toEqual(SHARES);
  });

  it('keeps "I did" apart from nothing recorded', () => {
    const answered = extractPhotosFromEvent(
      sign(build({ kind: 'uploader' })),
    )[0];
    const older = extractPhotosFromEvent(sign(build()))[0];

    expect(answered.credit).toEqual({ kind: 'uploader' });
    expect(older.credit).toBeUndefined();
    expect(older.url).toBe(PHOTO.url);
  });

  it('still loads the photo when the share tags are malformed', () => {
    const template = build();
    template.tags.push(['credit', 'other'], ['zap'], ['lnsplit', 'x']);

    const [photo] = extractPhotosFromEvent(sign(template));
    expect(photo.url).toBe(PHOTO.url);
    expect(photo.credit).toEqual({
      kind: 'shares',
      shares: [],
      photographerIsFirst: false,
      incomplete: true,
    });
  });
});

describe('parsePhotoCredit with untrusted tags', () => {
  it.each([
    ['a Lightning address in a zap tag', ['zap', 'ada@example.com', '', '1']],
    ['a short pubkey', ['zap', 'abc', '', '1']],
    ['a negative weight', ['zap', PUBKEY, '', '-5']],
    ['a zero weight', ['zap', PUBKEY, '', '0']],
    ['an infinite weight', ['zap', PUBKEY, '', 'Infinity']],
    ['an exponent weight', ['lnsplit', 'ada@example.com', '1e9', 'Ada']],
    ['a URL as address', ['lnsplit', 'https://evil.test/a', '1', 'Ada']],
    ['a path in the address', ['lnsplit', 'a@evil.test/x?y', '1', 'Ada']],
    ['an IP address domain', ['lnsplit', 'a@127.0.0.1', '1', 'Ada']],
    ['a missing name', ['lnsplit', 'ada@example.com', '1']],
    ['a name that is only markup', ['lnsplit', 'a@b.co', '1', '<b></b>']],
  ])('drops %s and reports the split as unreadable', (_label, tag) => {
    const credit = parsePhotoCredit([tag]);
    // A zero weight gives nothing away, so there is no split to report.
    if (tag.includes('0')) expect(credit).toBeUndefined();
    else expect(credit).toMatchObject({ shares: [], incomplete: true });
  });

  it.each([
    ['no share tag', []],
    ['an unreadable share tag', [['lnsplit', 'x']]],
  ])('never credits the uploader for "other" with %s', (_label, tags) => {
    expect(parsePhotoCredit([['credit', 'other'], ...tags])).toMatchObject({
      kind: 'shares',
      shares: [],
      incomplete: true,
    });
  });

  it('keeps a split complete when NIP-57 leaves a recipient out', () => {
    const credit = parsePhotoCredit([
      ['zap', PUBKEY, '', '1'],
      ['zap', 'b'.repeat(64)],
    ]);

    expect(credit).toEqual({
      kind: 'shares',
      photographerIsFirst: false,
      shares: [{ type: 'nostr', pubkey: PUBKEY, relay: '', weight: 1 }],
    });
  });

  it('does not name a photographer when the first recipient is unusable', () => {
    const credit = parsePhotoCredit([
      ['credit', 'other'],
      ['lnsplit', 'not-an-address', '70', 'Ada'],
      ['zap', PUBKEY, 'https://not-a-relay', '30'],
    ]);

    expect(credit).toEqual({
      kind: 'shares',
      photographerIsFirst: false,
      incomplete: true,
      shares: [{ type: 'nostr', pubkey: PUBKEY, relay: '', weight: 30 }],
    });
  });

  it('splits plain NIP-57 zap tags without weights equally', () => {
    const credit = parsePhotoCredit([
      ['zap', PUBKEY],
      ['zap', 'b'.repeat(64)],
    ]);

    expect(credit).toMatchObject({
      photographerIsFirst: false,
      shares: [{ weight: 1 }, { weight: 1 }],
    });
  });

  it('caps the recipients at three and reports the rest as lost', () => {
    const tags = ['a', 'b', 'c', 'd'].map((c) => [
      'zap',
      c.repeat(64),
      '',
      '1',
    ]);

    expect(parsePhotoCredit(tags)).toMatchObject({
      shares: { length: 3 },
      incomplete: true,
    });
  });
});

describe('createPhotoCreditTags', () => {
  const share = (weight: number) =>
    ({ type: 'nostr', pubkey: PUBKEY, relay: '', weight }) as const;
  const shares = (...weights: number[]): PhotoCredit => ({
    kind: 'shares',
    photographerIsFirst: true,
    shares: weights.map(share),
  });

  it.each([
    ['a total below 100', shares(40, 50)],
    ['a total above 100', shares(60, 50)],
    ['more than three recipients', shares(25, 25, 25, 25)],
    ['no recipients', shares()],
    ['a fractional percentage', shares(99.5, 0.5)],
  ])('refuses %s', (_label, credit) => {
    expect(() => createPhotoCreditTags(credit)).toThrow();
  });
});

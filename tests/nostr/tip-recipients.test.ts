import { describe, it, expect, vi } from 'vitest';
import {
  finalizeEvent,
  generateSecretKey,
  getPublicKey,
} from 'nostr-tools/pure';
import {
  getPhotoByline,
  getTipRecipients,
  loadProfiles,
  photoProfilePubkeys,
  type ProfilesByPubkey,
} from '../../src/lib/nostr/tip-recipients';
import type { PhotoCredit, TipShare } from '../../src/lib/nostr/types';

const UPLOADER = 'a'.repeat(64);
const ANA = 'b'.repeat(64);

const profile = (pubkey: string, displayName: string, lud16?: string) => ({
  pubkey,
  name: displayName,
  displayName,
  about: '',
  picture: '',
  lud16,
  createdAt: 1,
});
const PROFILES: ProfilesByPubkey = {
  [UPLOADER]: profile(UPLOADER, 'Emre', 'Emre@Example.com'),
  [ANA]: profile(ANA, 'Ana', 'https://evil.test/pay'),
};

const ana = (weight: number): TipShare => ({
  type: 'nostr',
  pubkey: ANA,
  relay: '',
  weight,
});
const ada: TipShare = {
  type: 'lightning',
  address: 'ada@example.com',
  name: 'Ada',
  weight: 20,
};
const shares = (list: TipShare[], photographerIsFirst = true): PhotoCredit => ({
  kind: 'shares',
  shares: list,
  photographerIsFirst,
});
const photo = (credit?: PhotoCredit) => ({ pubkey: UPLOADER, credit });

describe('getTipRecipients', () => {
  it('gives the uploader everything when there are no shares', () => {
    expect(getTipRecipients(photo(), PROFILES)).toEqual([
      {
        name: 'Emre',
        share: 1,
        pubkey: UPLOADER,
        lightningAddress: 'emre@example.com',
      },
    ]);
  });

  it('gives a single share everything and rejects a bad address', () => {
    expect(getTipRecipients(photo(shares([ana(7)])), PROFILES)).toEqual([
      { name: 'Ana', share: 1, pubkey: ANA, lightningAddress: null },
    ]);
  });

  it('falls back to a bech32 LNURL and ignores any other lud06', () => {
    const lnurl = 'LNURL1DP68GURN8GHJ7EM9W3SKCCNE9E3K7MF09EMK2MRV944KU';
    const withLud06 = (lud06: string) => ({
      [UPLOADER]: { ...profile(UPLOADER, 'Emre'), lud06 },
    });

    const [valid] = getTipRecipients(photo(), withLud06(lnurl)) ?? [];
    const [plain] =
      getTipRecipients(photo(), withLud06('https://evil.test/pay')) ?? [];

    expect(valid.lightningAddress).toBe(lnurl);
    expect(plain.lightningAddress).toBeNull();
  });

  it('turns relative weights into fractions', () => {
    const recipients = getTipRecipients(
      photo(shares([ana(80), ada])),
      PROFILES,
    );

    expect(recipients).toMatchObject([
      { name: 'Ana', share: 0.8 },
      { name: 'Ada', share: 0.2, lightningAddress: 'ada@example.com' },
    ]);
  });

  it('shows a short npub for a missing profile', () => {
    const [recipient] = getTipRecipients(photo(), {}) ?? [];

    expect(recipient.name).toMatch(/^npub1.{4}….{4}$/);
    expect(recipient.lightningAddress).toBeNull();
  });

  it('offers nothing when the split cannot be read', () => {
    const credit: PhotoCredit = {
      kind: 'shares',
      shares: [ana(30)],
      photographerIsFirst: false,
      incomplete: true,
    };

    expect(getTipRecipients(photo(credit), PROFILES)).toBeNull();
  });
});

describe('getPhotoByline', () => {
  it.each([
    ['nothing recorded', undefined, 'Emre', false],
    ['"I did"', { kind: 'uploader' } as const, 'Emre', true],
    ['a named photographer', shares([ana(100)]), 'Ana', true],
    ['a split naming none', shares([ana(100)], false), 'Emre', false],
    [
      'an unreadable split naming none',
      { ...shares([], false), incomplete: true } as PhotoCredit,
      'Emre',
      false,
    ],
  ])('names the right person for %s', (_label, credit, name, isAuthor) => {
    expect(getPhotoByline(photo(credit), PROFILES)).toEqual({
      name,
      isPhotographer: isAuthor,
    });
  });
});

describe('loading profiles', () => {
  const secretKey = generateSecretKey();
  const pubkey = getPublicKey(secretKey);
  const metadata = (name: string, createdAt: number) =>
    finalizeEvent(
      {
        kind: 0,
        created_at: createdAt,
        tags: [],
        content: JSON.stringify({ name }),
      },
      secretKey,
    );

  it('asks once for every uploader and recipient', async () => {
    const pubkeys = photoProfilePubkeys([
      photo(),
      photo(shares([ana(80), ada])),
      { pubkey: UPLOADER.toUpperCase() },
    ]);
    const queryEvents = vi.fn().mockResolvedValue([]);

    await loadProfiles(pubkeys, {
      pool: { queryEvents },
      relays: ['wss://relay.test'],
      timeoutMs: 10,
    });

    expect(pubkeys).toEqual([UPLOADER, ANA]);
    expect(queryEvents).toHaveBeenCalledTimes(1);
    expect(queryEvents.mock.calls[0][1]).toEqual({
      kinds: [0],
      authors: [UPLOADER, ANA],
    });
  });

  it('keeps the newest profile of a pubkey', async () => {
    const queryEvents = vi
      .fn()
      .mockResolvedValue([metadata('new', 20), metadata('old', 10)]);

    const profiles = await loadProfiles([pubkey], {
      pool: { queryEvents },
      relays: ['wss://relay.test'],
      timeoutMs: 10,
    });

    expect(profiles[pubkey].displayName).toBe('new');
  });
});

import { describe, it, expect, vi, afterEach } from 'vitest';
import {
  addShareRow,
  initialTipDraft,
  resolveTipDraft,
  type PayabilityChecks,
  type ShareDraft,
  type TipDraft,
} from '../../src/lib/nostr/tip-share-draft';
import { pubkeyToNpub } from '../../src/lib/nostr/keys';

const PUBKEY =
  '32e1827635450ebb3c5a7d12c1f8e7b2b514439ac10a67eef3d9fd9c5c68e245';
const NPUB = pubkeyToNpub(PUBKEY);

const payable: PayabilityChecks = {
  findLightningAddress: async () => 'profile@example.com',
  resolveEndpoint: async () => ({}),
};

function other(...rows: Array<Partial<ShareDraft>>): TipDraft {
  return {
    mode: 'other',
    rows: rows.map((row) => ({
      recipient: NPUB,
      name: '',
      percent: '100',
      ...row,
    })),
  };
}

const ADA = { recipient: 'Ada@Example.com', name: ' Ada ' };

describe('resolveTipDraft', () => {
  afterEach(() => {
    vi.useRealTimers();
  });

  it('records "I did" by default without checking anyone', async () => {
    const resolveEndpoint = vi.fn();

    await expect(
      resolveTipDraft(initialTipDraft(), { ...payable, resolveEndpoint }),
    ).resolves.toEqual({ kind: 'uploader' });
    expect(resolveEndpoint).not.toHaveBeenCalled();
  });

  it('starts "Someone else" with 100% for the photographer', () => {
    expect(initialTipDraft().rows).toEqual([
      { recipient: '', name: '', percent: '100' },
    ]);
  });

  it('resolves an npub and a Lightning address after checking both', async () => {
    const resolveEndpoint = vi.fn(async () => ({}));

    const credit = await resolveTipDraft(
      other({ ...ADA, percent: '60' }, { percent: '40' }),
      { ...payable, resolveEndpoint },
    );

    expect(credit).toMatchObject({
      kind: 'shares',
      photographerIsFirst: true,
      shares: [
        { type: 'lightning', address: 'ada@example.com', name: 'Ada' },
        { type: 'nostr', pubkey: PUBKEY, weight: 40 },
      ],
    });
    expect(resolveEndpoint.mock.calls).toEqual([
      ['ada@example.com'],
      ['profile@example.com'],
    ]);
  });

  it.each([
    ['recipient', other({ recipient: 'npub1broken' })],
    ['recipient', other({ recipient: 'nsec1secret' })],
    ['name', other({ recipient: 'ada@example.com' })],
    ['percent', other({ percent: '0' })],
    ['percent', other({ percent: '50.5' }, { ...ADA, percent: '49.5' })],
    ['total', other({ percent: '90' })],
    ['duplicate', other({ percent: '50' }, { percent: '50' })],
    ['recipientCount', other({}, {}, {}, {})],
  ])('refuses with "%s"', async (code, draft) => {
    await expect(resolveTipDraft(draft, payable)).rejects.toMatchObject({
      code,
    });
  });

  it('refuses an npub whose profile has no Lightning address', async () => {
    await expect(
      resolveTipDraft(other({}), {
        ...payable,
        findLightningAddress: async () => null,
      }),
    ).rejects.toMatchObject({ code: 'noLightning', row: 1 });
  });

  it('refuses an address whose LNURL endpoint fails', async () => {
    await expect(
      resolveTipDraft(other(ADA), {
        ...payable,
        resolveEndpoint: async () => {
          throw new Error('HTTP 404');
        },
      }),
    ).rejects.toMatchObject({ code: 'unreachable', row: 1 });
  });

  it('gives up on an LNURL endpoint that never answers', async () => {
    vi.useFakeTimers();
    const result = expect(
      resolveTipDraft(other(ADA), {
        ...payable,
        resolveEndpoint: () => new Promise(() => {}),
      }),
    ).rejects.toMatchObject({ code: 'unreachable' });

    await vi.advanceTimersByTimeAsync(10_000);
    await result;
  });
});

describe('addShareRow', () => {
  it('pre-fills the unassigned share and stops at three recipients', () => {
    const two = addShareRow(other({ percent: '70' }), NPUB);
    expect(two.rows[1]).toMatchObject({ recipient: NPUB, percent: '30' });

    const three = addShareRow(two);
    expect(addShareRow(three)).toBe(three);
  });
});

import { describe, it, expect, vi } from 'vitest';
import { planTip } from '../../src/lib/lightning/tip-plan';
import { splitTipAmount } from '../../src/lib/lightning/tip-split';
import { METADATA, ana, emre } from './helpers/tip';

describe('splitTipAmount', () => {
  it.each([
    [100, [0.8, 0.2], [80, 20]],
    [101, [0.2, 0.8], [20, 81]],
    [100, [1 / 3, 1 / 3, 1 / 3], [34, 33, 33]],
    // 100 * 0.29 is 28.999999999999996 in floating point
    [100, [0.29, 0.71], [29, 71]],
    [1, [0.8, 0.2], [1, 0]],
  ])('splits %i sats by %j', (total, shares, expected) => {
    expect(splitTipAmount(total, shares)).toEqual(expected);
  });
});

describe('planTip', () => {
  const resolve = vi.fn(async () => METADATA);

  it('gives each recipient their own part', async () => {
    const plan = await planTip([ana, emre], 100, resolve);

    expect(plan).toMatchObject({
      ok: true,
      payments: [
        { sats: 80, status: 'waiting' },
        { sats: 20, status: 'waiting' },
      ],
    });
  });

  it('keeps the part of a recipient without an address for nobody', async () => {
    const noAddress = { ...emre, lightningAddress: null };

    const plan = await planTip([ana, noAddress], 100, resolve);

    expect(plan).toMatchObject({
      ok: true,
      payments: [
        { sats: 80, status: 'waiting' },
        { sats: 20, status: 'unpayable' },
      ],
    });
  });

  it('keeps the part of an unreachable recipient as a failed payment', async () => {
    const plan = await planTip([ana, emre], 100, async (address) => {
      if (address.startsWith('emre')) throw new Error('HTTP 502');
      return METADATA;
    });

    expect(plan).toMatchObject({
      ok: true,
      payments: [{ sats: 80 }, { sats: 20, status: 'failed' }],
    });
  });

  it('stops before any payment when a part is below a minimum', async () => {
    const plan = await planTip([ana, emre], 100, async (address) => ({
      ...METADATA,
      minSendable: address.startsWith('emre') ? 50_000 : 1000,
    }));

    expect(plan).toEqual({
      ok: false,
      problem: {
        kind: 'belowMinimum',
        name: 'Emre',
        sats: 20,
        limitSats: 50,
      },
    });
  });

  it('stops when a part is above a maximum', async () => {
    const plan = await planTip([ana], 100, async () => ({
      ...METADATA,
      maxSendable: 50_000,
    }));

    expect(plan).toMatchObject({
      ok: false,
      problem: { kind: 'aboveMaximum', limitSats: 50 },
    });
  });
});

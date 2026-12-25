import { describe, it, expect } from 'vitest';
import {
  addressLabel,
  failureMessage,
  fill,
  tipButtonLabel,
  tipDestination,
} from '../../src/components/lightning/tip-text';
import { TIP_TEXT } from '../../src/lib/i18n/tip';
import { ana, emre, plainInvoice } from './helpers/tip';

const text = TIP_TEXT.en;
const ORGANIZER = 'f'.repeat(64);

const destination = (
  recipients: (typeof ana)[],
  organizerLud16?: string,
  pubkey = ORGANIZER,
) =>
  tipDestination(text, recipients, {
    locale: 'en',
    organizer: {
      pubkey,
      profiles: {
        [ORGANIZER]: {
          pubkey: ORGANIZER,
          name: 'club',
          displayName: 'Club',
          about: '',
          picture: '',
          lud16: organizerLud16,
          createdAt: 1,
        },
      },
    },
  });

describe('tip wording', () => {
  it('fills values without reading them as patterns or placeholders', () => {
    expect(fill('{name}: {sats}', { name: "$' {sats}", sats: 5 })).toBe(
      "$' {sats}: 5",
    );
  });

  it('labels the button by who is paid and what was recorded', () => {
    const shares = {
      kind: 'shares' as const,
      shares: [],
      photographerIsFirst: true,
    };

    expect(tipButtonLabel(text, shares, [ana])).toBe('Tip Ana for this photo');
    expect(tipButtonLabel(text, undefined, [emre])).toBe(
      'Tip Emre, who uploaded this photo',
    );
    expect(tipButtonLabel(text, shares, [ana, emre])).toBe(
      'Tip for this photo',
    );
  });

  it('says the sats do not go to the organizer', () => {
    expect(destination([ana])).toBe(
      'Sats go directly to Ana, not the organizer',
    );
  });

  it('does not claim that when the organizer is paid', () => {
    expect(destination([emre], undefined, emre.pubkey)).toBe(
      'Sats go directly to Emre, the organizer',
    );
    // Recognised by address too, as a bare Lightning address has no pubkey
    expect(destination([ana, emre], 'ana@wallet.example')).toBe(
      'Sats go directly to Ana and Emre',
    );
  });

  it('names only those who can be paid', () => {
    expect(destination([ana, { ...emre, lightningAddress: null }])).toBe(
      'Sats go directly to Ana, not the organizer',
    );
  });

  it('shows the host behind a bech32 LNURL', () => {
    const lnurl =
      'lnurl1dp68gurn8ghj7em9w3skccne9e3k7mf09emk2mrv944kummhdchkcmn4wfk8qtm9d4ex2h47d0d';

    expect(addressLabel(lnurl)).toBe('getalby.com');
    expect(addressLabel('ana@wallet.example')).toBe('ana@wallet.example');
  });

  it('explains a failed payment in the language of the page', () => {
    const failed = {
      recipient: ana,
      sats: 80,
      status: 'failed' as const,
      error: 'HTTP 500',
    };

    expect(failureMessage(TIP_TEXT.tr, failed)).toBe(
      'Ana için fatura alınamadı. (HTTP 500)',
    );
    // With an invoice the sats may have left the wallet, so warn first
    expect(
      failureMessage(text, { ...failed, invoice: plainInvoice(80) }),
    ).toContain('Check your wallet before you pay again.');
  });
});

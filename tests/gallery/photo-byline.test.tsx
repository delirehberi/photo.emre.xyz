import { describe, it, expect } from 'vitest';
import { renderToStaticMarkup } from 'react-dom/server';
import { PhotoByline } from '../../src/components/gallery/PhotoByline';
import { I18nProvider } from '../../src/lib/i18n/context';
import type { ProfilesByPubkey } from '../../src/lib/nostr/tip-recipients';
import type { PhotoCredit, PhotoMetadata } from '../../src/lib/nostr/types';

const UPLOADER = 'a'.repeat(64);
const PROFILES: ProfilesByPubkey = {
  [UPLOADER]: {
    pubkey: UPLOADER,
    name: 'emre',
    displayName: 'Emre',
    about: '',
    picture: '',
    createdAt: 1,
  },
};

const NO_RUNS = { get: () => undefined, set: () => undefined };

const render = (
  credit?: PhotoCredit,
  { profiles = PROFILES, tip = false } = {},
) =>
  renderToStaticMarkup(
    <I18nProvider initialLocale="en">
      <PhotoByline
        photo={{ pubkey: UPLOADER, sha256: 'b', credit } as PhotoMetadata}
        profiles={profiles}
        tip={tip ? { runs: NO_RUNS } : undefined}
      />
    </I18nProvider>,
  );

const SPLIT: PhotoCredit = {
  kind: 'shares',
  photographerIsFirst: true,
  shares: [
    {
      type: 'lightning',
      address: 'ana@example.com',
      name: "Ana $'",
      weight: 80,
    },
    { type: 'nostr', pubkey: UPLOADER, relay: '', weight: 20 },
  ],
};

describe('PhotoByline', () => {
  it('says who uploaded an older photo, without percentages', () => {
    const html = render();

    expect(html).toContain('Uploaded by Emre');
    expect(html).not.toContain('%');
  });

  it('names the photographer and every share', () => {
    const html = render(SPLIT);

    expect(html).toContain('Photo by Ana $&#x27;');
    expect(html).toContain('Ana $&#x27; 80% · Emre 20%');
  });

  it('names a lone recipient who is not the person in the byline', () => {
    const html = render({
      ...SPLIT,
      photographerIsFirst: false,
      shares: [SPLIT.shares[0]],
    });

    expect(html).toContain('Uploaded by Emre');
    expect(html).toContain('100%');
  });

  it('shows no percentages for an unreadable split', () => {
    const html = render({ ...SPLIT, incomplete: true });

    expect(html).toContain('Photo by Ana');
    expect(html).not.toContain('%');
  });

  it('offers a tip and names the recipients before the screen opens', () => {
    const html = render(SPLIT, { tip: true });

    expect(html).toContain('<button');
    expect(html).toContain('Tip for this photo');
    expect(html).toContain('Ana $&#x27; 80% · Emre 20%');
    // Emre has no address, so only Ana is said to receive sats
    expect(html).toContain('Sats go directly to Ana $&#x27;</p>');
  });

  it('shows the name without a button when nobody has an address', () => {
    const html = render(undefined, { tip: true });

    expect(html).toContain('Uploaded by Emre');
    expect(html).not.toContain('<button');
    expect(html).not.toContain('Sats go');
  });

  it('offers no tip when the split cannot be read', () => {
    const profiles = {
      [UPLOADER]: { ...PROFILES[UPLOADER], lud16: 'emre@example.com' },
    };
    const html = render(
      {
        kind: 'shares',
        shares: [],
        photographerIsFirst: false,
        incomplete: true,
      },
      { profiles, tip: true },
    );

    expect(html).not.toContain('<button');
  });
});

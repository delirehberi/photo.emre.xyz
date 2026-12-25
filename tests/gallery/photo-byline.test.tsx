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

const render = (credit?: PhotoCredit) =>
  renderToStaticMarkup(
    <I18nProvider initialLocale="en">
      <PhotoByline
        photo={{ pubkey: UPLOADER, credit } as PhotoMetadata}
        profiles={PROFILES}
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
});

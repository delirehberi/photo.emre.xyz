import { describe, it, expect } from 'vitest';
import { renderToString } from 'react-dom/server';
import { PhotoTip } from '../../src/components/lightning/PhotoTip';
import { TIP_TEXT } from '../../src/lib/i18n/tip';
import { TipRun } from '../../src/lib/lightning/tip-run';
import { photoKey } from '../../src/lib/nostr/photo-link';
import type { PhotoMetadata } from '../../src/lib/nostr/types';
import { ana, fakeIo } from './helpers/tip';

const HASH = 'a'.repeat(64);

const copyOf = (pubkey: string) =>
  ({ id: pubkey, pubkey, sha256: HASH }) as PhotoMetadata;

describe('PhotoTip with a file two people uploaded', () => {
  it('shows a tip in progress only on the copy it was sent from', () => {
    const tipped = copyOf('b'.repeat(64));
    const other = copyOf('c'.repeat(64));
    const run = new TipRun(
      [{ recipient: ana, sats: 100, status: 'paid' }],
      fakeIo(),
    );
    const started = new Map([[photoKey(tipped), run]]);
    const render = (photo: PhotoMetadata) =>
      renderToString(
        <PhotoTip
          photo={photo}
          profiles={{}}
          recipients={[ana]}
          runs={{ get: (key) => started.get(key), set: () => undefined }}
        />,
      );

    const { yourTip } = TIP_TEXT.tr;
    expect(render(tipped)).toContain(yourTip);
    expect(render(other)).not.toContain(yourTip);
  });
});

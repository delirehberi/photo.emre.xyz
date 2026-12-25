import { describe, it, expect } from 'vitest';
import { renderToString } from 'react-dom/server';
import { TipSharesField } from '../../src/components/gallery/TipSharesField';
import {
  initialTipDraft,
  type TipDraft,
} from '../../src/lib/nostr/tip-share-draft';

function render(draft: TipDraft): string {
  return renderToString(<TipSharesField draft={draft} onChange={() => {}} />);
}

describe('TipSharesField', () => {
  it('asks who took the photos and hides recipients for "I did"', () => {
    const html = render(initialTipDraft());

    expect(html).toContain('Bu fotoğrafları kim çekti?');
    expect(html).not.toContain('npub1...');
  });

  it('shows the Lightning warning and asks for a name with an address', () => {
    const html = render({
      mode: 'other',
      rows: [{ recipient: 'ada@example.com', name: 'Ada', percent: '100' }],
    });

    expect(html).toContain('sonradan düzenlenemez');
    expect(html).toContain('value="Ada"');
  });
});

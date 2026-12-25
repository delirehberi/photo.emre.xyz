import { describe, it, expect } from 'vitest';
import { photoDeleteCopy } from '../../src/components/gallery/PhotoDeleteDialog';
import { canUploaderDeletePhoto } from '../../src/lib/nostr/delete-own-photo';

const UPLOADER =
  '32e1827635450ebb3c5a7d12c1f8e7b2b514439ac10a67eef3d9fd9c5c68e245';
const OTHER =
  '1111111111111111111111111111111111111111111111111111111111111111';

describe('Photo deletion UI', () => {
  it('tells the uploader that other relays and servers may keep copies', () => {
    const copy = photoDeleteCopy('en');
    expect(copy.title).toBe('Delete this photo?');
    expect(copy.copies).toContain(
      'Other relays and media servers may still keep copies of this photo.',
    );
  });

  it('shows the delete action only to the signed-in uploader', () => {
    expect(canUploaderDeletePhoto(UPLOADER, 'nip07', UPLOADER)).toBe(true);
    expect(canUploaderDeletePhoto(OTHER, 'nip07', UPLOADER)).toBe(false);
    expect(canUploaderDeletePhoto(UPLOADER, 'readOnly', UPLOADER)).toBe(false);
    expect(canUploaderDeletePhoto(null, 'nip07', UPLOADER)).toBe(false);
  });
});

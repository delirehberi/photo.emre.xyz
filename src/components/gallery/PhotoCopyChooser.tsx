/** Asks which uploader's copy an old, hash-only photo link meant. */

import { useI18n } from '@/lib/i18n/context';
import { SHARE_TEXT } from '@/lib/i18n/share';
import { getThumbnailUrl } from '@/lib/media/transformer';
import { photoKey } from '@/lib/nostr/photo-link';
import {
  getPhotoByline,
  type ProfilesByPubkey,
} from '@/lib/nostr/tip-recipients';
import type { PhotoMetadata } from '@/lib/nostr/types';
import { Button } from '@/components/ui/button';

interface PhotoCopyChooserProps {
  copies: PhotoMetadata[];
  profiles: ProfilesByPubkey;
  onChoose: (photo: PhotoMetadata) => void;
}

export function PhotoCopyChooser({
  copies,
  profiles,
  onChoose,
}: PhotoCopyChooserProps) {
  const { t, locale } = useI18n();
  if (copies.length === 0) return null;

  return (
    <div
      role="group"
      aria-label={SHARE_TEXT[locale].chooseCopy}
      className="rounded-xl border border-amber-300 bg-amber-50 p-4 space-y-3"
    >
      <p className="text-sm text-stone-800">{SHARE_TEXT[locale].chooseCopy}</p>
      <div className="flex flex-wrap gap-2">
        {copies.map((copy) => {
          // The uploader, not the credited photographer: copies can share one.
          const { name } = getPhotoByline({ pubkey: copy.pubkey }, profiles);
          return (
            <Button
              key={photoKey(copy)}
              variant="outline"
              className="h-auto gap-2 whitespace-normal py-1.5 text-xs"
              onClick={() => onChoose(copy)}
            >
              <img
                src={getThumbnailUrl(copy.url)}
                alt=""
                className="h-10 w-10 rounded object-cover"
              />
              <span>{t.lightbox.uploadedBy.replace('{name}', () => name)}</span>
            </Button>
          );
        })}
      </div>
    </div>
  );
}

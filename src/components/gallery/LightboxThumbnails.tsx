import type { PhotoMetadata } from '@/lib/nostr/types';
import { useI18n } from '@/lib/i18n/context';
import { cn } from '@/lib/utils';
import { getThumbnailUrl } from '@/lib/media';
import { photoKey } from '@/lib/nostr/photo-link';

interface LightboxThumbnailsProps {
  photos: PhotoMetadata[];
  currentIndex: number;
  onSelect: (index: number) => void;
}

/** Bottom thumbnail navigation strip of the photo viewer. */
export function LightboxThumbnails({
  photos,
  currentIndex,
  onSelect,
}: LightboxThumbnailsProps) {
  const { t } = useI18n();
  if (photos.length <= 1) return null;

  return (
    <div className="relative z-30 flex items-center justify-center gap-2 border-t border-zinc-800/80 bg-zinc-950/70 p-3 backdrop-blur-md overflow-x-auto max-w-full">
      {photos.map((p, idx) => (
        <button
          key={photoKey(p)}
          type="button"
          onClick={() => onSelect(idx)}
          className={cn(
            'relative h-12 w-12 flex-shrink-0 overflow-hidden rounded-md border transition-all duration-200 focus:outline-none',
            idx === currentIndex
              ? 'border-amber-400 ring-2 ring-amber-400/40 scale-105'
              : 'border-zinc-800 opacity-60 hover:opacity-100',
          )}
          aria-label={t.lightbox.jumpToPhoto.replace(
            '{index}',
            String(idx + 1),
          )}
        >
          <img
            src={getThumbnailUrl(p.url)}
            alt=""
            className="h-full w-full object-cover"
          />
        </button>
      ))}
    </div>
  );
}

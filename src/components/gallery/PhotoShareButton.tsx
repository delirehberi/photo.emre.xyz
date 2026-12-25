/**
 * Shares the link to one photo: the device's share menu when there is one,
 * otherwise the link is copied.
 */

import { useState } from 'react';
import { Check, Share2, TriangleAlert } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { useI18n } from '@/lib/i18n/context';
import { SHARE_TEXT, type ShareDictionary } from '@/lib/i18n/share';
import { writePhotoLink } from '@/lib/nostr/photo-link';
import type { PhotoMetadata } from '@/lib/nostr/types';

const STATUS_DURATION_MS = 2000;

export type ShareOutcome = 'shared' | 'copied' | 'cancelled' | 'failed';

/** The parts of `navigator` used here: either may be missing in a browser. */
export interface ShareTarget {
  share?: (data: ShareData) => Promise<void>;
  clipboard?: { writeText: (text: string) => Promise<void> };
}

async function copyLink(
  url: string,
  target: ShareTarget,
): Promise<ShareOutcome> {
  if (!target.clipboard) return 'failed';
  try {
    await target.clipboard.writeText(url);
    return 'copied';
  } catch (error) {
    console.warn('Could not copy the photo link:', error);
    return 'failed';
  }
}

export async function shareLink(
  data: { url: string; title?: string },
  target: ShareTarget,
): Promise<ShareOutcome> {
  if (!target.share) return copyLink(data.url, target);
  try {
    await target.share(data);
    return 'shared';
  } catch (error) {
    // The visitor closed the share menu: that is a choice, not a failure.
    if (error instanceof Error && error.name === 'AbortError') {
      return 'cancelled';
    }
    console.warn('Share menu failed, copying the link instead:', error);
    return copyLink(data.url, target);
  }
}

/** The current album page, without its other parameters, linking to `photo`. */
function photoUrl(photo: PhotoMetadata): string {
  const url = new URL(window.location.pathname, window.location.origin);
  writePhotoLink(url, photo);
  return url.href;
}

function statusLabel(
  text: ShareDictionary,
  outcome: ShareOutcome | null,
): string {
  if (outcome === 'copied') return text.linkCopied;
  return outcome === 'failed' ? text.failed : text.share;
}

function StatusIcon({ outcome }: { outcome: ShareOutcome | null }) {
  if (outcome === 'copied') {
    return <Check className="h-3.5 w-3.5 text-emerald-400" />;
  }
  if (outcome === 'failed') {
    return <TriangleAlert className="h-3.5 w-3.5 text-rose-400" />;
  }
  return <Share2 className="h-3.5 w-3.5 text-amber-400" />;
}

export function PhotoShareButton({
  photo,
  albumTitle,
}: {
  photo: PhotoMetadata;
  albumTitle?: string;
}) {
  const { locale } = useI18n();
  const [outcome, setOutcome] = useState<ShareOutcome | null>(null);
  const label = statusLabel(SHARE_TEXT[locale], outcome);

  const handleShare = async () => {
    const data = { url: photoUrl(photo), title: albumTitle };
    setOutcome(await shareLink(data, navigator));
    setTimeout(() => setOutcome(null), STATUS_DURATION_MS);
  };

  return (
    <Button
      variant="outline"
      size="sm"
      onClick={handleShare}
      className="h-8 text-xs gap-1.5"
      title={label}
      aria-label={label}
    >
      <StatusIcon outcome={outcome} />
      <span className="hidden sm:inline" aria-live="polite">
        {label}
      </span>
    </Button>
  );
}

import type { PhotoMetadata } from '@/lib/nostr/types';
import { useI18n } from '@/lib/i18n/context';
import {
  getPhotoByline,
  getTipRecipients,
  type ProfilesByPubkey,
} from '@/lib/nostr/tip-recipients';
import {
  PhotoTip,
  type PhotoTipOptions,
} from '@/components/lightning/PhotoTip';

interface PhotoBylineProps {
  photo: PhotoMetadata;
  profiles: ProfilesByPubkey;
  /** Adds the tip button under the name */
  tip?: PhotoTipOptions;
}

/** Who the photo is by and, when it is not only them, who receives the sats. */
export function PhotoByline({ photo, profiles, tip }: PhotoBylineProps) {
  const { t, locale } = useI18n();
  const byline = getPhotoByline(photo, profiles);
  const recipients = getTipRecipients(photo, profiles) ?? [];
  const showSplit =
    recipients.length > 1 ||
    (recipients.length === 1 && recipients[0].name !== byline.name);
  const percent = new Intl.NumberFormat(locale === 'en' ? 'en-US' : 'tr-TR', {
    style: 'percent',
    maximumFractionDigits: 0,
  });
  const template = byline.isPhotographer
    ? t.lightbox.photoBy
    : t.lightbox.uploadedBy;
  const split = showSplit && (
    <p className="text-xs text-zinc-400">
      {recipients
        .map(({ name, share }) => `${name} ${percent.format(share)}`)
        .join(' · ')}
    </p>
  );

  return (
    <div className="relative z-30 border-t border-zinc-800/80 bg-zinc-950/70 px-4 py-2 text-center break-words">
      <p className="text-sm font-semibold text-zinc-100">
        {/* A function, so "$" in a profile name is not read as a pattern. */}
        {template.replace('{name}', () => byline.name)}
      </p>
      {tip ? (
        <PhotoTip
          {...tip}
          photo={photo}
          profiles={profiles}
          recipients={recipients}
        >
          {split}
        </PhotoTip>
      ) : (
        split
      )}
    </div>
  );
}

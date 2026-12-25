/**
 * Owner-only entry point to the album edit screen.
 * photo.emre.xyz
 */

import { useContext } from 'react';
import { Pencil } from 'lucide-react';
import { AuthProvider, AuthContext, useAuth } from '@/lib/nostr/auth/context';
import { I18nProvider, getLocalizedPath } from '@/lib/i18n/context';
import type { Locale } from '@/lib/i18n/dictionary';
import { isAlbumOwner } from '@/lib/nostr/schemas/album';
import type { EventAlbum } from '@/lib/nostr/types';

export interface AlbumOwnerEditLinkProps {
  album?: EventAlbum | null;
  albumPath: string;
  initialLocale?: Locale;
}

function AlbumOwnerEditLinkContent({
  album,
  albumPath,
  initialLocale = 'tr',
}: AlbumOwnerEditLinkProps) {
  const { user } = useAuth();
  if (!album || !user || !isAlbumOwner(album.pubkey, user.pubkey)) {
    return null;
  }

  const href = `${getLocalizedPath(albumPath, initialLocale)}?edit=1`;
  const isEnglish = initialLocale === 'en';

  return (
    <div className="mb-4 flex justify-end">
      <a
        href={href}
        className="inline-flex items-center gap-1.5 rounded-md border border-zinc-200 bg-white px-3 py-1.5 text-xs font-semibold text-zinc-800 shadow-xs hover:bg-zinc-50"
      >
        <Pencil className="h-3.5 w-3.5 text-amber-600" />
        {isEnglish ? 'Edit album' : 'Albümü düzenle'}
      </a>
    </div>
  );
}

export function AlbumOwnerEditLink(props: AlbumOwnerEditLinkProps) {
  const existingContext = useContext(AuthContext);
  const content = <AlbumOwnerEditLinkContent {...props} />;
  const withAuth = existingContext ? (
    content
  ) : (
    <AuthProvider>{content}</AuthProvider>
  );
  return (
    <I18nProvider initialLocale={props.initialLocale}>{withAuth}</I18nProvider>
  );
}

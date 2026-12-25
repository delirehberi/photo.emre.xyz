/**
 * Owner-only album edit page island.
 * Loads the newest replaceable album, republishes with the same kind and d tag,
 * warns on concurrent edits, and purges the related edge cache.
 * photo.emre.xyz
 */

import { useCallback, useEffect, useState } from 'react';
import { AuthProvider, useAuth } from '@/lib/nostr/auth/context';
import { I18nProvider, getLocalizedPath } from '@/lib/i18n/context';
import type { Locale } from '@/lib/i18n/dictionary';
import { AuthModal } from '@/components/auth/AuthModal';
import { Button } from '@/components/ui/button';
import { EventAlbumEditor } from '@/components/events/EventAlbumEditor';
import {
  albumVersionChanged,
  createUpdatedEventAlbumTemplate,
  datetimeLocalToUnixSeconds,
  isAlbumOwner,
  parseEventAlbum,
} from '@/lib/nostr/schemas/album';
import { extractPhotosFromEvent } from '@/lib/nostr/schemas/photo';
import {
  queryDeletionEvents,
  withoutDeletedEvents,
} from '@/lib/nostr/deletion';
import { getSharedRelayPool } from '@/lib/nostr/pool';
import { DEFAULT_RELAYS, NOSTR_KINDS } from '@/lib/nostr/config';
import { encodeAlbumNaddr, resolveAlbumTarget } from '@/lib/nostr/identifiers';
import { invalidateEdgeCache } from '@/lib/cache/invalidate-client';
import type { EventAlbum, NostrEvent, PhotoMetadata } from '@/lib/nostr/types';
import {
  AlertCircle,
  ArrowLeft,
  KeyRound,
  Loader2,
  ShieldAlert,
} from 'lucide-react';

export interface EventAlbumEditPageProps {
  targetId?: string;
  initialLocale?: Locale;
  initialEvent?: NostrEvent | null;
  initialPhotos?: PhotoMetadata[];
}

async function loadNewestAlbumEvent(
  targetId: string,
): Promise<{ event: NostrEvent; album: EventAlbum; relays: string[] } | null> {
  const resolved = resolveAlbumTarget(targetId);
  const relays = Array.from(
    new Set([...DEFAULT_RELAYS, ...(resolved.relays || [])]),
  );
  const pool = getSharedRelayPool();
  const event = await pool.queryOne(relays, resolved.filter, {
    timeoutMs: 6000,
  });
  if (!event) return null;
  return { event, album: parseEventAlbum(event), relays };
}

async function loadAlbumPhotos(
  album: EventAlbum,
  relays: string[],
): Promise<PhotoMetadata[]> {
  const pool = getSharedRelayPool();
  const photoEvents = await pool.queryEvents(
    relays,
    {
      kinds: [NOSTR_KINDS.PHOTO_METADATA, NOSTR_KINDS.PICTURE_EVENT],
      '#a': [album.coordinate],
    },
    { timeoutMs: 4000 },
  );
  const deletions = await queryDeletionEvents(
    photoEvents.map((item) => item.id),
    { pool, relays, timeoutMs: 1500 },
  );
  const visible = withoutDeletedEvents(photoEvents, deletions);
  const photos: PhotoMetadata[] = [];
  for (const photoEvent of visible) {
    try {
      photos.push(...extractPhotosFromEvent(photoEvent, album.coordinate));
    } catch {
      // Discard invalid photo events
    }
  }
  return photos;
}

function EventAlbumEditContent({
  targetId,
  initialLocale = 'tr',
  initialEvent = null,
  initialPhotos = [],
}: EventAlbumEditPageProps) {
  const { user, signer } = useAuth();
  const locale = initialLocale;
  const isEnglish = locale === 'en';

  const [authModalOpen, setAuthModalOpen] = useState(false);
  const [loading, setLoading] = useState(!initialEvent);
  const [event, setEvent] = useState<NostrEvent | null>(initialEvent);
  const [album, setAlbum] = useState<EventAlbum | null>(
    initialEvent ? parseEventAlbum(initialEvent) : null,
  );
  const [photos, setPhotos] = useState<PhotoMetadata[]>(initialPhotos);
  const [relays, setRelays] = useState<string[]>(Array.from(DEFAULT_RELAYS));
  const [loadError, setLoadError] = useState<string | null>(null);
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [successMessage, setSuccessMessage] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [concurrentChange, setConcurrentChange] = useState(false);

  const albumHref = album
    ? getLocalizedPath(
        `/album/${encodeAlbumNaddr({
          pubkey: album.pubkey,
          dTag: album.dTag,
          kind: album.kind,
        })}`,
        locale,
      )
    : getLocalizedPath('/events', locale);

  const loadLatest = useCallback(async () => {
    if (!targetId) {
      setLoadError(
        isEnglish ? 'Missing album identifier.' : 'Albüm kimliği eksik.',
      );
      setLoading(false);
      return;
    }

    setLoading(true);
    setLoadError(null);
    setConcurrentChange(false);
    setSubmitError(null);

    try {
      const loaded = await loadNewestAlbumEvent(targetId);
      if (!loaded) {
        setEvent(null);
        setAlbum(null);
        setPhotos([]);
        setLoadError(
          isEnglish
            ? 'Album could not be loaded from the relays.'
            : 'Albüm rölelerden yüklenemedi.',
        );
        return;
      }
      setEvent(loaded.event);
      setAlbum(loaded.album);
      setRelays(loaded.relays);
      const nextPhotos = await loadAlbumPhotos(loaded.album, loaded.relays);
      setPhotos(nextPhotos);
    } catch (err: unknown) {
      setLoadError(err instanceof Error ? err.message : String(err));
    } finally {
      setLoading(false);
    }
  }, [targetId, isEnglish]);

  useEffect(() => {
    void loadLatest();
  }, [loadLatest]);

  useEffect(() => {
    if (!event || !targetId) return;
    const loadedId = event.id;
    const timer = window.setInterval(() => {
      void (async () => {
        try {
          const latest = await loadNewestAlbumEvent(targetId);
          if (latest && albumVersionChanged(loadedId, latest.event.id)) {
            setConcurrentChange(true);
          }
        } catch {
          // Keep editing; submit will re-check.
        }
      })();
    }, 15000);
    return () => window.clearInterval(timer);
  }, [event, targetId]);

  const handleSubmit = async (payload: {
    fields: {
      title: string;
      summary: string;
      description: string;
      location: string;
      coverImage: string;
      startDateLocal: string;
      endDateLocal: string;
    };
    overwriteConcurrent: boolean;
  }) => {
    setSubmitError(null);
    setSuccessMessage(null);

    if (!event || !album) return;

    if (!signer || signer.type === 'readOnly' || !user) {
      setSubmitError(
        isEnglish
          ? 'Sign in with the album owner key to publish changes.'
          : 'Değişiklikleri yayınlamak için albüm sahibi anahtarıyla giriş yapın.',
      );
      return;
    }

    const signerPubkey = await signer.getPublicKey();
    if (!isAlbumOwner(album.pubkey, signerPubkey)) {
      setSubmitError(
        isEnglish
          ? 'Only the album owner can edit this album.'
          : 'Bu albümü yalnızca sahibi düzenleyebilir.',
      );
      return;
    }

    setSubmitting(true);
    try {
      if (targetId) {
        const latest = await loadNewestAlbumEvent(targetId);
        if (
          latest &&
          albumVersionChanged(event.id, latest.event.id) &&
          !payload.overwriteConcurrent
        ) {
          setConcurrentChange(true);
          setSubmitError(
            isEnglish
              ? 'This album changed while you were editing. Reload the latest version or confirm overwrite.'
              : 'Siz düzenlerken albüm değişti. En yeni sürümü yükleyin veya üzerine yazmayı onaylayın.',
          );
          return;
        }
      }

      const template = createUpdatedEventAlbumTemplate(
        event,
        {
          title: payload.fields.title,
          summary: payload.fields.summary,
          description: payload.fields.description,
          coverImage: payload.fields.coverImage || undefined,
          startDate: datetimeLocalToUnixSeconds(payload.fields.startDateLocal),
          endDate: datetimeLocalToUnixSeconds(payload.fields.endDateLocal),
          location: payload.fields.location,
        },
        {
          startDateLocal: payload.fields.startDateLocal,
          endDateLocal: payload.fields.endDateLocal,
        },
      );

      const signed = await signer.signEvent(template);
      const pool = getSharedRelayPool();
      await pool.publishEvent(signed, relays);

      try {
        await invalidateEdgeCache({
          signer,
          origin: window.location.origin,
          purpose: 'Invalidate edge cache after album edit',
          body: { coordinate: album.coordinate },
        });
      } catch (purgeErr: unknown) {
        setSubmitError(
          isEnglish
            ? `Album published, but cache purge failed: ${
                purgeErr instanceof Error ? purgeErr.message : String(purgeErr)
              }`
            : `Albüm yayınlandı ancak önbellek temizlenemedi: ${
                purgeErr instanceof Error ? purgeErr.message : String(purgeErr)
              }`,
        );
        return;
      }

      setSuccessMessage(
        isEnglish
          ? 'Album updated. Redirecting to the album page...'
          : 'Albüm güncellendi. Albüm sayfasına yönlendiriliyorsunuz...',
      );
      window.setTimeout(() => {
        window.location.href = albumHref;
      }, 800);
    } catch (err: unknown) {
      setSubmitError(err instanceof Error ? err.message : String(err));
    } finally {
      setSubmitting(false);
    }
  };

  if (!user) {
    return (
      <div className="max-w-xl mx-auto rounded-3xl border border-zinc-200 bg-white p-8 text-center shadow-sm space-y-5">
        <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-amber-50 text-amber-600">
          <KeyRound className="h-6 w-6" />
        </div>
        <h1 className="text-xl font-bold text-zinc-900">
          {isEnglish
            ? 'Sign in to edit this album'
            : 'Albümü düzenlemek için giriş yapın'}
        </h1>
        <p className="text-xs text-zinc-500">
          {isEnglish
            ? 'Only the album owner can change these details.'
            : 'Bu bilgileri yalnızca albüm sahibi değiştirebilir.'}
        </p>
        <Button onClick={() => setAuthModalOpen(true)} className="w-full gap-2">
          <KeyRound className="h-4 w-4 text-amber-400" />
          {isEnglish ? 'Connect' : 'Bağlan'}
        </Button>
        <AuthModal
          open={authModalOpen}
          onOpenChange={setAuthModalOpen}
          defaultTab="extension"
        />
      </div>
    );
  }

  if (loading) {
    return (
      <div className="flex items-center justify-center gap-2 py-16 text-sm text-zinc-500">
        <Loader2 className="h-4 w-4 animate-spin" />
        {isEnglish
          ? 'Loading the newest album version...'
          : 'Albümün en yeni sürümü yükleniyor...'}
      </div>
    );
  }

  if (loadError || !event || !album) {
    return (
      <div className="max-w-xl mx-auto rounded-2xl border border-rose-200 bg-rose-50 p-6 text-sm text-rose-800 space-y-3">
        <div className="flex items-start gap-2">
          <AlertCircle className="h-4 w-4 mt-0.5" />
          <span>
            {loadError ||
              (isEnglish ? 'Album not found.' : 'Albüm bulunamadı.')}
          </span>
        </div>
        <a
          href={getLocalizedPath('/events', locale)}
          className="inline-flex items-center gap-1.5 text-xs font-medium text-rose-900 underline"
        >
          <ArrowLeft className="h-3.5 w-3.5" />
          {isEnglish ? 'Back to events' : 'Etkinliklere dön'}
        </a>
      </div>
    );
  }

  if (!isAlbumOwner(album.pubkey, user.pubkey)) {
    return (
      <div className="max-w-xl mx-auto rounded-2xl border border-zinc-200 bg-white p-8 text-center shadow-sm space-y-4">
        <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-zinc-100 text-zinc-600">
          <ShieldAlert className="h-6 w-6" />
        </div>
        <h1 className="text-xl font-bold text-zinc-900">
          {isEnglish
            ? 'You cannot edit this album'
            : 'Bu albümü düzenleyemezsiniz'}
        </h1>
        <p className="text-xs text-zinc-500">
          {isEnglish
            ? 'Only the album owner can change the details and cover.'
            : 'Ayrıntıları ve kapağı yalnızca albüm sahibi değiştirebilir.'}
        </p>
        <a
          href={albumHref}
          className="inline-flex items-center gap-1.5 text-xs font-semibold text-zinc-900 underline"
        >
          <ArrowLeft className="h-3.5 w-3.5" />
          {isEnglish ? 'Back to album' : 'Albüme dön'}
        </a>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <a
        href={albumHref}
        className="inline-flex items-center gap-1.5 text-xs font-medium text-zinc-500 hover:text-zinc-900 transition-colors"
      >
        <ArrowLeft className="h-3.5 w-3.5" />
        {isEnglish ? 'Back to album' : 'Albüme dön'}
      </a>
      <EventAlbumEditor
        key={event.id}
        event={event}
        photos={photos}
        locale={locale}
        submitting={submitting}
        concurrentChange={concurrentChange}
        errorMessage={submitError}
        successMessage={successMessage}
        onReloadLatest={() => {
          void loadLatest();
        }}
        onSubmit={handleSubmit}
      />
    </div>
  );
}

export function EventAlbumEditPage(props: EventAlbumEditPageProps) {
  return (
    <AuthProvider>
      <I18nProvider initialLocale={props.initialLocale}>
        <EventAlbumEditContent {...props} />
      </I18nProvider>
    </AuthProvider>
  );
}

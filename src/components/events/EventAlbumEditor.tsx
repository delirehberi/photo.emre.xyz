/**
 * Owner album editor: details plus cover picked from album photos.
 * photo.emre.xyz
 */

import { useMemo, useState, type SyntheticEvent } from 'react';
import { Button } from '@/components/ui/button';
import {
  AlertCircle,
  Calendar,
  CheckCircle2,
  Image as ImageIcon,
  Loader2,
  MapPin,
} from 'lucide-react';
import {
  createUpdatedEventAlbumTemplate,
  datetimeLocalToUnixSeconds,
  parseEventAlbum,
  unixSecondsToDatetimeLocal,
} from '@/lib/nostr/schemas/album';
import type { EventAlbum, NostrEvent, PhotoMetadata } from '@/lib/nostr/types';
import type { Locale } from '@/lib/i18n/dictionary';

export interface EventAlbumEditorProps {
  event: NostrEvent;
  photos: PhotoMetadata[];
  locale?: Locale;
  submitting?: boolean;
  concurrentChange?: boolean;
  errorMessage?: string | null;
  successMessage?: string | null;
  onReloadLatest?: () => void;
  onSubmit: (payload: {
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
  }) => Promise<void> | void;
}

function uniquePhotoUrls(photos: PhotoMetadata[]): PhotoMetadata[] {
  const seen = new Set<string>();
  const unique: PhotoMetadata[] = [];
  for (const photo of photos) {
    const url = photo.url?.trim();
    if (!url || seen.has(url)) continue;
    seen.add(url);
    unique.push(photo);
  }
  return unique;
}

export function EventAlbumEditor({
  event,
  photos,
  locale = 'tr',
  submitting = false,
  concurrentChange = false,
  errorMessage,
  successMessage,
  onReloadLatest,
  onSubmit,
}: EventAlbumEditorProps) {
  const album: EventAlbum = useMemo(() => parseEventAlbum(event), [event]);
  const coverChoices = useMemo(() => uniquePhotoUrls(photos), [photos]);
  const isEnglish = locale === 'en';

  const [title, setTitle] = useState(album.title);
  const [summary, setSummary] = useState(album.summary);
  const [description, setDescription] = useState(album.description || '');
  const [location, setLocation] = useState(album.location || '');
  const [coverImage, setCoverImage] = useState(album.coverImage || '');
  const [startDateLocal, setStartDateLocal] = useState(
    unixSecondsToDatetimeLocal(album.startDate),
  );
  const [endDateLocal, setEndDateLocal] = useState(
    unixSecondsToDatetimeLocal(album.endDate),
  );
  const [overwriteConcurrent, setOverwriteConcurrent] = useState(false);
  const [localError, setLocalError] = useState<string | null>(null);

  const handleSubmit = async (e: SyntheticEvent) => {
    e.preventDefault();
    setLocalError(null);

    if (title.trim().length < 3) {
      setLocalError(
        isEnglish
          ? 'Title must be at least 3 characters.'
          : 'Etkinlik başlığı en az 3 karakter olmalıdır.',
      );
      return;
    }

    if (concurrentChange && !overwriteConcurrent) {
      setLocalError(
        isEnglish
          ? 'This album changed while you were editing. Reload the latest version or confirm overwrite.'
          : 'Siz düzenlerken albüm değişti. En yeni sürümü yükleyin veya üzerine yazmayı onaylayın.',
      );
      return;
    }

    try {
      createUpdatedEventAlbumTemplate(
        event,
        {
          title,
          summary: summary.trim() || title.trim(),
          description,
          coverImage: coverImage || undefined,
          startDate: datetimeLocalToUnixSeconds(startDateLocal),
          endDate: datetimeLocalToUnixSeconds(endDateLocal),
          location,
        },
        { startDateLocal, endDateLocal },
      );
    } catch (err: unknown) {
      setLocalError(err instanceof Error ? err.message : String(err));
      return;
    }

    await onSubmit({
      fields: {
        title: title.trim(),
        summary: summary.trim() || title.trim(),
        description: description.trim(),
        location: location.trim(),
        coverImage: coverImage.trim(),
        startDateLocal,
        endDateLocal,
      },
      overwriteConcurrent,
    });
  };

  return (
    <div className="w-full max-w-3xl mx-auto rounded-2xl border border-zinc-200 bg-white p-6 sm:p-8 shadow-sm">
      <div className="flex items-center gap-3 border-b border-zinc-100 pb-5">
        <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-amber-50 text-amber-600">
          <Calendar className="h-5 w-5" />
        </div>
        <div>
          <h2 className="text-lg font-bold text-zinc-900">
            {isEnglish ? 'Edit album' : 'Albümü düzenle'}
          </h2>
          <p className="text-xs text-zinc-500">
            {isEnglish
              ? 'Update the title, description, dates, location, and cover. The album keeps its original identifier.'
              : 'Başlık, açıklama, tarihler, konum ve kapağı güncelleyin. Albüm kimliği aynı kalır.'}
          </p>
        </div>
      </div>

      {(errorMessage || localError) && (
        <div className="mt-4 rounded-xl border border-rose-200 bg-rose-50 p-3 text-xs text-rose-700 flex items-start gap-2">
          <AlertCircle className="h-4 w-4 shrink-0 mt-0.5 text-rose-600" />
          <span>{errorMessage || localError}</span>
        </div>
      )}

      {successMessage && (
        <div className="mt-4 rounded-xl border border-emerald-200 bg-emerald-50 p-3 text-xs text-emerald-800 flex items-start gap-2">
          <CheckCircle2 className="h-4 w-4 shrink-0 mt-0.5 text-emerald-600" />
          <span>{successMessage}</span>
        </div>
      )}

      {concurrentChange && (
        <div className="mt-4 rounded-xl border border-amber-200 bg-amber-50 p-3 text-xs text-amber-900 space-y-2">
          <div className="flex items-start gap-2">
            <AlertCircle className="h-4 w-4 shrink-0 mt-0.5 text-amber-600" />
            <span>
              {isEnglish
                ? 'This album was updated after you opened the editor. Reload the latest version, or confirm that you want to overwrite it.'
                : 'Bu albüm siz düzenleyiciyi açtıktan sonra güncellendi. En yeni sürümü yükleyin veya üzerine yazmak istediğinizi onaylayın.'}
            </span>
          </div>
          <div className="flex flex-wrap gap-2">
            {onReloadLatest && (
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={onReloadLatest}
              >
                {isEnglish ? 'Reload latest' : 'En yeniyi yükle'}
              </Button>
            )}
            <label className="inline-flex items-center gap-2 text-xs font-medium">
              <input
                type="checkbox"
                checked={overwriteConcurrent}
                onChange={(e) => setOverwriteConcurrent(e.target.checked)}
              />
              {isEnglish
                ? 'Overwrite the newer version'
                : 'Daha yeni sürümün üzerine yaz'}
            </label>
          </div>
        </div>
      )}

      <form onSubmit={handleSubmit} className="mt-6 space-y-4 text-xs">
        <div className="space-y-1">
          <label
            htmlFor="edit-album-title"
            className="font-semibold text-zinc-800 block"
          >
            {isEnglish ? 'Title' : 'Başlık'} *
          </label>
          <input
            id="edit-album-title"
            type="text"
            required
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            className="w-full px-3 py-2 text-xs bg-zinc-50 border border-zinc-200 rounded-lg text-zinc-900 focus:outline-none focus:ring-2 focus:ring-zinc-900 focus:bg-white"
          />
        </div>

        <div className="space-y-1">
          <label
            htmlFor="edit-album-summary"
            className="font-semibold text-zinc-800 block"
          >
            {isEnglish ? 'Short summary' : 'Kısa özet'}
          </label>
          <input
            id="edit-album-summary"
            type="text"
            value={summary}
            onChange={(e) => setSummary(e.target.value)}
            className="w-full px-3 py-2 text-xs bg-zinc-50 border border-zinc-200 rounded-lg text-zinc-900 focus:outline-none focus:ring-2 focus:ring-zinc-900 focus:bg-white"
          />
        </div>

        <div className="space-y-1">
          <label
            htmlFor="edit-album-description"
            className="font-semibold text-zinc-800 block"
          >
            {isEnglish ? 'Description' : 'Açıklama'}
          </label>
          <textarea
            id="edit-album-description"
            rows={4}
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            className="w-full px-3 py-2 text-xs bg-zinc-50 border border-zinc-200 rounded-lg text-zinc-900 focus:outline-none focus:ring-2 focus:ring-zinc-900 focus:bg-white resize-none"
          />
        </div>

        <div className="space-y-1">
          <label
            htmlFor="edit-album-location"
            className="font-semibold text-zinc-800 flex items-center gap-1"
          >
            <MapPin className="h-3 w-3 text-zinc-400" />
            {isEnglish ? 'Location' : 'Konum'}
          </label>
          <input
            id="edit-album-location"
            type="text"
            value={location}
            onChange={(e) => setLocation(e.target.value)}
            className="w-full px-3 py-2 text-xs bg-zinc-50 border border-zinc-200 rounded-lg text-zinc-900 focus:outline-none focus:ring-2 focus:ring-zinc-900 focus:bg-white"
          />
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div className="space-y-1">
            <label
              htmlFor="edit-album-start"
              className="font-semibold text-zinc-800 block"
            >
              {isEnglish ? 'Start' : 'Başlangıç'}
            </label>
            <input
              id="edit-album-start"
              type="datetime-local"
              value={startDateLocal}
              onChange={(e) => setStartDateLocal(e.target.value)}
              className="w-full px-3 py-2 text-xs bg-zinc-50 border border-zinc-200 rounded-lg text-zinc-900 focus:outline-none focus:ring-2 focus:ring-zinc-900 focus:bg-white"
            />
          </div>
          <div className="space-y-1">
            <label
              htmlFor="edit-album-end"
              className="font-semibold text-zinc-800 block"
            >
              {isEnglish ? 'End' : 'Bitiş'}
            </label>
            <input
              id="edit-album-end"
              type="datetime-local"
              value={endDateLocal}
              onChange={(e) => setEndDateLocal(e.target.value)}
              className="w-full px-3 py-2 text-xs bg-zinc-50 border border-zinc-200 rounded-lg text-zinc-900 focus:outline-none focus:ring-2 focus:ring-zinc-900 focus:bg-white"
            />
          </div>
        </div>

        <fieldset className="space-y-2 pt-2 border-t border-zinc-100">
          <legend className="font-semibold text-zinc-800 flex items-center gap-1.5">
            <ImageIcon className="h-4 w-4 text-amber-600" />
            {isEnglish ? 'Cover photo' : 'Kapak fotoğrafı'}
          </legend>
          <p className="text-[11px] text-zinc-500">
            {isEnglish
              ? 'Pick a photo already in this album.'
              : 'Bu albümdeki fotoğraflardan birini seçin.'}
          </p>

          {coverImage && (
            <div className="flex items-center gap-3">
              <img
                src={coverImage}
                alt={isEnglish ? 'Selected cover' : 'Seçilen kapak'}
                className="h-16 w-24 object-cover rounded-lg border border-zinc-200"
              />
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => setCoverImage('')}
              >
                {isEnglish ? 'Clear cover' : 'Kapağı kaldır'}
              </Button>
            </div>
          )}

          {coverChoices.length === 0 ? (
            <p className="text-[11px] text-zinc-500">
              {isEnglish
                ? 'This album has no photos to use as a cover yet.'
                : 'Kapak olarak seçilebilecek fotoğraf henüz yok.'}
            </p>
          ) : (
            <div className="grid grid-cols-3 sm:grid-cols-4 gap-2">
              {coverChoices.map((photo) => {
                const selected = coverImage === photo.url;
                return (
                  <button
                    key={photo.id}
                    type="button"
                    onClick={() => setCoverImage(photo.url)}
                    className={`relative aspect-square overflow-hidden rounded-lg border ${
                      selected
                        ? 'border-amber-500 ring-2 ring-amber-400'
                        : 'border-zinc-200 hover:border-zinc-400'
                    }`}
                    aria-pressed={selected}
                    aria-label={
                      photo.summary ||
                      photo.alt ||
                      (isEnglish ? 'Use as cover' : 'Kapak yap')
                    }
                  >
                    <img
                      src={photo.url}
                      alt={photo.summary || photo.alt || ''}
                      className="h-full w-full object-cover"
                    />
                  </button>
                );
              })}
            </div>
          )}
        </fieldset>

        <p className="text-[11px] text-zinc-400 font-mono">
          d: {album.dTag} · kind {album.kind}
        </p>

        <Button
          type="submit"
          variant="default"
          className="w-full gap-2 mt-2 font-semibold"
          disabled={submitting}
        >
          {submitting ? (
            <Loader2 className="h-4 w-4 animate-spin" />
          ) : (
            <Calendar className="h-4 w-4 text-amber-400" />
          )}
          <span>
            {submitting
              ? isEnglish
                ? 'Publishing...'
                : 'Yayınlanıyor...'
              : isEnglish
                ? 'Save and publish'
                : 'Kaydet ve yayınla'}
          </span>
        </Button>
      </form>
    </div>
  );
}

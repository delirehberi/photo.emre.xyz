/**
 * Links to one photo of an album: `?photo=<sha256>&by=<uploader>`, and the
 * link preview of the album page they open.
 *
 * A photo is identified by its hash AND its uploader, because two people can
 * upload the same file and each copy has its own recipients.
 */

import { getDictionary, getLocalizedPath } from '@/lib/i18n/context';
import type { Locale } from '@/lib/i18n/dictionary';
import { getThumbnailUrl } from '@/lib/media/transformer';
import { npubToHex, validateNpub } from './keys';
import { sanitizePubkey, sanitizeSha256 } from './sanitizer';
import { getPhotoByline, type ProfilesByPubkey } from './tip-recipients';
import type { EventAlbum, PhotoMetadata } from './types';

const PHOTO_PARAM = 'photo';
const UPLOADER_PARAM = 'by';
/** Height of the smaller version returned by `getThumbnailUrl`. */
const THUMBNAIL_HEIGHT = 500;
const SITE_NAME = 'photo.emre.xyz';

export interface PhotoLink {
  sha256: string;
  /** Null in links made before the uploader was added. */
  uploader: string | null;
}

type PhotoIdentity = Pick<PhotoMetadata, 'sha256' | 'pubkey'>;

export function photoKey({ sha256, pubkey }: PhotoIdentity): string {
  return `${sha256}:${pubkey}`.toLowerCase();
}

function parseUploader(value: string | null): string | null {
  if (!value) return null;
  return validateNpub(value) ? npubToHex(value) : sanitizePubkey(value);
}

/** Query values are untrusted: anything but a SHA-256 hash is no photo link. */
export function parsePhotoLink(params: URLSearchParams): PhotoLink | null {
  const sha256 = sanitizeSha256(params.get(PHOTO_PARAM));
  if (!sha256) return null;
  return { sha256, uploader: parseUploader(params.get(UPLOADER_PARAM)) };
}

/** The query string of a photo link, in the one form the app writes. */
export function photoLinkSearch({ sha256, uploader }: PhotoLink): string {
  const params = new URLSearchParams({ [PHOTO_PARAM]: sha256 });
  if (uploader) params.set(UPLOADER_PARAM, uploader);
  return `?${params}`;
}

export function removePhotoLink(url: URL): void {
  url.searchParams.delete(PHOTO_PARAM);
  url.searchParams.delete(UPLOADER_PARAM);
}

export function writePhotoLink(url: URL, photo: PhotoIdentity): void {
  removePhotoLink(url);
  url.searchParams.set(PHOTO_PARAM, photo.sha256.toLowerCase());
  url.searchParams.set(UPLOADER_PARAM, photo.pubkey.toLowerCase());
}

/** One entry per uploader whose copy the link can mean. */
export function findLinkedPhotos(
  photos: readonly PhotoMetadata[],
  link: PhotoLink | null,
): PhotoMetadata[] {
  if (!link) return [];
  const copies = new Map<string, PhotoMetadata>();
  for (const photo of photos) {
    if (photo.sha256.toLowerCase() !== link.sha256) continue;
    const uploader = photo.pubkey.toLowerCase();
    if (link.uploader && uploader !== link.uploader) continue;
    if (!copies.has(uploader)) copies.set(uploader, photo);
  }
  return [...copies.values()];
}

/** The linked photo, or null when none or more than one uploader matches. */
export function findLinkedPhoto(
  photos: readonly PhotoMetadata[],
  link: PhotoLink | null,
): PhotoMetadata | null {
  const copies = findLinkedPhotos(photos, link);
  return copies.length === 1 ? copies[0] : null;
}

export interface PreviewImage {
  url: string;
  width: number;
  height: number;
}

/** The smaller version when the server offers one: chat apps skip large images. */
export function previewImage({
  url,
  dimensions,
}: Pick<PhotoMetadata, 'url' | 'dimensions'>): PreviewImage {
  const smaller = getThumbnailUrl(url);
  if (smaller === url || dimensions.height <= THUMBNAIL_HEIGHT) {
    return { url, width: dimensions.width, height: dimensions.height };
  }
  return {
    url: smaller,
    width: Math.round(
      dimensions.width * (THUMBNAIL_HEIGHT / dimensions.height),
    ),
    height: THUMBNAIL_HEIGHT,
  };
}

export interface AlbumPreviewInput {
  album: Pick<EventAlbum, 'title'>;
  photos: readonly PhotoMetadata[];
  profiles: ProfilesByPubkey;
  link: PhotoLink | null;
  locale: Locale;
  /** Absolute URL of the album page, without locale prefix or query. */
  albumUrl: string;
}

export interface AlbumPreview {
  title: string;
  /** Unset when there is no photo: the layout has a default image. */
  image?: string;
  imageSize?: { width: number; height: number };
  /** Set only when the link names one photo. */
  shareUrl?: string;
  /** False for a link that matches nothing, so it gets no cache entry. */
  cacheable: boolean;
}

function photoTitle(
  photo: PhotoMetadata,
  { profiles, locale, album }: AlbumPreviewInput,
): string {
  const { lightbox } = getDictionary(locale);
  const { name, isPhotographer } = getPhotoByline(photo, profiles);
  const template = isPhotographer ? lightbox.photoBy : lightbox.uploadedBy;
  // A function, so "$" in a profile name is not read as a pattern.
  return `${template.replace('{name}', () => name)} — ${album.title} — ${SITE_NAME}`;
}

function photoShareUrl(
  photo: PhotoMetadata,
  { albumUrl, locale }: AlbumPreviewInput,
): string {
  const url = new URL(albumUrl);
  url.pathname = getLocalizedPath(url.pathname, locale);
  writePhotoLink(url, photo);
  return url.href;
}

/** Preview tags of an album page, for a plain album link or a photo link. */
export function buildAlbumPreview(input: AlbumPreviewInput): AlbumPreview {
  const { album, photos, link } = input;
  const copies = findLinkedPhotos(photos, link);
  const linked = copies.length === 1 ? copies[0] : null;
  const shown = linked ?? photos[0];
  const image = shown?.url ? previewImage(shown) : null;

  return {
    title: linked ? photoTitle(linked, input) : `${album.title} — ${SITE_NAME}`,
    image: image?.url,
    imageSize: image ? { width: image.width, height: image.height } : undefined,
    shareUrl: linked ? photoShareUrl(linked, input) : undefined,
    cacheable: !link || copies.length > 0,
  };
}

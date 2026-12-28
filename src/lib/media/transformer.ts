/**
 * media.emre.xyz thumbnail URL helpers
 * photo.emre.xyz
 */

export const SUPPORTED_THUMBNAIL_EXTENSIONS = [
  'gif',
  'jpg',
  'jpeg',
  'heic',
  'png',
  'svg',
  'webp',
] as const;

export type SupportedThumbnailExtension =
  (typeof SUPPORTED_THUMBNAIL_EXTENSIONS)[number];

const THUMBNAIL_EXTENSION_REGEX = new RegExp(
  `\\.(${SUPPORTED_THUMBNAIL_EXTENSIONS.join('|')})$`,
  'i',
);

/**
 * Checks if a given URL is hosted on media.emre.xyz and has a supported thumbnail extension.
 */
export function isTransformableMediaUrl(
  url: string | null | undefined,
): boolean {
  if (!url || typeof url !== 'string') return false;
  try {
    const parsed = new URL(url);
    if (parsed.hostname.toLowerCase() !== 'media.emre.xyz') {
      return false;
    }
    return THUMBNAIL_EXTENSION_REGEX.test(parsed.pathname);
  } catch {
    return false;
  }
}

/**
 * Returns a transformed thumbnail URL (height=500) for media.emre.xyz images.
 * Preserves existing search params and leaves third-party or non-matching URLs intact.
 */
export function getThumbnailUrl(url: string | null | undefined): string {
  if (!url || typeof url !== 'string') return url || '';
  try {
    const parsed = new URL(url);
    if (
      parsed.hostname.toLowerCase() === 'media.emre.xyz' &&
      THUMBNAIL_EXTENSION_REGEX.test(parsed.pathname)
    ) {
      parsed.searchParams.set('thumbnail', 'true');
      return parsed.toString();
    }
    return url;
  } catch {
    return url;
  }
}

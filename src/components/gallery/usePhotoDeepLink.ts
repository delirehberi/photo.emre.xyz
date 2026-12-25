import { useEffect, useMemo, useState } from 'react';
import { findLinkedPhotos, type PhotoLink } from '@/lib/nostr/photo-link';
import type { PhotoMetadata } from '@/lib/nostr/types';

interface PhotoDeepLinkOptions {
  photos: PhotoMetadata[];
  link: PhotoLink | null;
  viewerOpen: boolean;
  onOpen: (photo: PhotoMetadata) => void;
}

const NO_COPIES: PhotoMetadata[] = [];

/**
 * Opens the photo the page was linked to, once. When the link matches the copies
 * of several uploaders it opens none, and returns them for the visitor to choose.
 */
export function usePhotoDeepLink({
  photos,
  link,
  viewerOpen,
  onOpen,
}: PhotoDeepLinkOptions): PhotoMetadata[] {
  const [answered, setAnswered] = useState(false);
  const copies = useMemo(() => findLinkedPhotos(photos, link), [photos, link]);

  // Any photo in the viewer answers the link, however it was opened.
  useEffect(() => {
    if (viewerOpen) setAnswered(true);
  }, [viewerOpen]);

  useEffect(() => {
    if (!answered && copies.length === 1) onOpen(copies[0]);
  }, [answered, copies, onOpen]);

  return !answered && copies.length > 1 ? copies : NO_COPIES;
}

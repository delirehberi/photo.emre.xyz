import { useEffect, useRef } from 'react';
import {
  findLinkedPhoto,
  parsePhotoLink,
  removePhotoLink,
  writePhotoLink,
} from '@/lib/nostr/photo-link';
import type { PhotoMetadata } from '@/lib/nostr/types';

interface ViewerPhotoUrlOptions {
  open: boolean;
  photos: PhotoMetadata[];
  currentPhoto: PhotoMetadata | null;
  onSelect: (index: number) => void;
  onOpenChange: (open: boolean) => void;
}

function replaceUrl(change: (url: URL) => void): void {
  const url = new URL(window.location.href);
  change(url);
  if (url.href !== window.location.href) {
    window.history.replaceState({}, '', url.toString());
  }
}

/** Keeps the photo link in the address bar in step with the photo viewer. */
export function useViewerPhotoUrl({
  open,
  photos,
  currentPhoto,
  onSelect,
  onOpenChange,
}: ViewerPhotoUrlOptions): void {
  const wasOpen = useRef(false);

  // Only a viewer that was open removes the link: one that is still waiting for
  // its photo, or for the visitor to choose a copy, keeps it.
  useEffect(() => {
    if (open && currentPhoto) {
      wasOpen.current = true;
      replaceUrl((url) => writePhotoLink(url, currentPhoto));
    } else if (!open && wasOpen.current) {
      wasOpen.current = false;
      replaceUrl(removePhotoLink);
    }
  }, [open, currentPhoto]);

  // Browser back and forward navigation
  useEffect(() => {
    const handlePopState = () => {
      const link = parsePhotoLink(new URLSearchParams(window.location.search));
      const photo = findLinkedPhoto(photos, link);
      if (photo) {
        onSelect(photos.indexOf(photo));
        onOpenChange(true);
      } else if (!link && open) {
        onOpenChange(false);
      }
    };

    window.addEventListener('popstate', handlePopState);
    return () => window.removeEventListener('popstate', handlePopState);
  }, [open, photos, onSelect, onOpenChange]);
}

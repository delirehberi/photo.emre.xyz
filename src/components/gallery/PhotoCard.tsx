import { useState, useRef, useEffect, useCallback, memo } from 'react';
import type { PhotoMetadata } from '@/lib/nostr/types';
import { Badge } from '@/components/ui/badge';
import { Maximize2, AlertCircle, RefreshCw, Users, Camera } from 'lucide-react';
import { cn } from '@/lib/utils';
import { getThumbnailUrl } from '@/lib/media';
import { useI18n } from '@/lib/i18n/context';

export interface PhotoCardProps {
  photo: PhotoMetadata;
  isCommunity?: boolean;
  priority?: boolean;
  onClick?: (photo: PhotoMetadata) => void;
  className?: string;
  forceLoadingState?: boolean;
  forceErrorState?: boolean;
}

export const PhotoCard = memo(function PhotoCard({
  photo,
  isCommunity = false,
  priority = false,
  onClick,
  className,
  forceLoadingState = false,
  forceErrorState = false,
}: PhotoCardProps) {
  const { t } = useI18n();
  const [imageState, setImageState] = useState<'loading' | 'loaded' | 'error'>(
    forceLoadingState ? 'loading' : forceErrorState ? 'error' : 'loading',
  );
  const imgRef = useRef<HTMLImageElement | null>(null);
  const displayUrl = getThumbnailUrl(photo.url);

  // Check if the image element is already complete (e.g. cached or loaded before hydration)
  const checkImageCompletion = useCallback((img: HTMLImageElement | null) => {
    if (!img) return;
    if (img.complete) {
      if (img.naturalWidth > 0) {
        setImageState('loaded');
      } else {
        setImageState('error');
      }
    }
  }, []);

  const handleImageRef = useCallback(
    (node: HTMLImageElement | null) => {
      imgRef.current = node;
      checkImageCompletion(node);
    },
    [checkImageCompletion],
  );

  useEffect(() => {
    if (forceLoadingState) {
      setImageState('loading');
      return;
    }
    if (forceErrorState) {
      setImageState('error');
      return;
    }

    const img = imgRef.current;
    if (img?.complete) {
      if (img.naturalWidth > 0) {
        setImageState('loaded');
      } else {
        setImageState('error');
      }
    } else {
      setImageState('loading');
    }
  }, [displayUrl, forceLoadingState, forceErrorState]);

  const fallbackName = t.photoCard.photoFallbackNamed.replace(
    '{id}',
    photo.sha256.slice(0, 8),
  );
  const aspectRatio = photo.dimensions.aspectRatio || 1.5;

  const handleKeyDown = (e: React.KeyboardEvent<HTMLDivElement>) => {
    if (e.key === 'Enter' || e.key === ' ') {
      e.preventDefault();
      onClick?.(photo);
    }
  };

  const handleRetry = (e: React.MouseEvent) => {
    e.stopPropagation();
    setImageState('loading');
    if (imgRef.current) {
      const currentSrc = imgRef.current.src;
      imgRef.current.src = '';
      imgRef.current.src = currentSrc;
    }
  };

  const isActuallyLoaded =
    !forceLoadingState && !forceErrorState && imageState === 'loaded';
  const isActuallyError = forceErrorState || imageState === 'error';

  return (
    <div
      role="button"
      tabIndex={0}
      aria-label={photo.summary || photo.alt || fallbackName}
      onClick={() => onClick?.(photo)}
      onKeyDown={handleKeyDown}
      className={cn(
        'group relative w-full overflow-hidden rounded-xl border border-stone-200/90 bg-stone-900 shadow-xs transition-all duration-300 hover:border-stone-400 hover:shadow-xl focus:outline-none focus:ring-2 focus:ring-amber-500/40 cursor-pointer select-none break-inside-avoid mb-4',
        className,
      )}
      style={{
        aspectRatio: `${aspectRatio}`,
      }}
    >
      {/* 1. Shimmer skeleton placeholder for zero Cumulative Layout Shift (CLS) */}
      {!isActuallyLoaded && !isActuallyError && (
        <div
          className="absolute inset-0 z-10 flex flex-col items-center justify-center bg-stone-900 animate-pulse motion-reduce:animate-none text-stone-500"
          aria-label={t.photoCard.loadingLabel}
        >
          <Camera className="w-8 h-8 stroke-1 text-stone-700 animate-bounce motion-reduce:animate-none mb-2" />
          <span className="text-[11px] font-mono text-stone-500">
            {photo.dimensions.width} &times; {photo.dimensions.height}
          </span>
        </div>
      )}

      {/* 2. Error fallback state */}
      {isActuallyError && (
        <div className="absolute inset-0 z-20 flex flex-col items-center justify-center p-4 bg-stone-900 text-center text-stone-300">
          <AlertCircle className="w-7 h-7 text-rose-500 mb-2" />
          <p className="text-xs font-semibold text-stone-200 mb-1">
            {t.photoCard.loadFailed}
          </p>
          <p className="text-[10px] text-stone-500 max-w-[180px] truncate mb-3 font-mono">
            SHA: {photo.sha256.slice(0, 16)}...
          </p>
          <button
            type="button"
            onClick={handleRetry}
            className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded bg-stone-800 hover:bg-stone-700 text-xs font-mono text-stone-200 transition-colors cursor-pointer"
          >
            <RefreshCw className="w-3 h-3" />
            {t.photoCard.retry}
          </button>
        </div>
      )}

      {/* 3. High-res image element with lazy or priority loading */}
      {!forceErrorState && (
        <img
          ref={handleImageRef}
          src={displayUrl}
          alt={photo.alt || photo.summary || fallbackName}
          loading={priority ? 'eager' : 'lazy'}
          decoding="async"
          onLoad={() => setImageState('loaded')}
          onError={() => setImageState('error')}
          className={cn(
            'absolute inset-0 h-full w-full object-cover transition-all duration-700 ease-out group-hover:scale-105 opacity-90 group-hover:opacity-100',
            isActuallyLoaded ? 'opacity-100' : 'opacity-0',
          )}
        />
      )}

      {/* 4. Top badges (Community uploader badge, EXIF indicator) */}
      <div className="absolute top-3 left-3 right-3 z-20 flex items-center justify-between pointer-events-none">
        {isCommunity ? (
          <Badge
            variant="community"
            className="shadow-sm backdrop-blur-xs bg-indigo-950/80 border-indigo-500/40 text-indigo-200 text-[10px] py-0.5 px-2 font-mono uppercase tracking-wider"
          >
            <Users className="w-3 h-3 mr-1 text-indigo-400" />
            {t.photoCard.community}
          </Badge>
        ) : (
          <span />
        )}

        {photo.exif && (
          <Badge
            variant="outline"
            className="shadow-sm backdrop-blur-xs bg-stone-950/80 border-stone-800 text-[10px] py-0.5 px-2 font-mono text-stone-300"
          >
            {photo.exif.aperture || photo.exif.iso ? (
              <span>
                {photo.exif.aperture}{' '}
                {photo.exif.iso ? `ISO${photo.exif.iso}` : ''}
              </span>
            ) : (
              <Camera className="w-3 h-3 text-stone-400" />
            )}
          </Badge>
        )}
      </div>

      {/* 5. Hover information overlay */}
      <div className="absolute inset-0 z-20 flex flex-col justify-end bg-gradient-to-t from-black/85 via-black/30 to-transparent p-4 opacity-0 transition-opacity duration-300 group-hover:opacity-100 text-white">
        <div className="flex items-end justify-between gap-2">
          <div className="min-w-0 flex-1">
            <p className="text-xs font-semibold text-white truncate">
              {photo.summary || photo.alt || t.photoCard.photoFallback}
            </p>
            <p className="text-[10px] font-mono text-stone-300 mt-0.5">
              {photo.dimensions.width} &times; {photo.dimensions.height}
              {photo.exif?.model ? ` \u2022 ${photo.exif.model}` : ''}
            </p>
          </div>

          <div className="flex h-7 w-7 items-center justify-center rounded-full bg-stone-900/60 text-amber-400 backdrop-blur-xs shadow-xs border border-stone-700">
            <Maximize2 className="h-3.5 w-3.5" />
          </div>
        </div>
      </div>
    </div>
  );
});

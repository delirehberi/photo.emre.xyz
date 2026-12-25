import { useState, type TouchEvent } from 'react';

const SWIPE_THRESHOLD_PX = 50;

/** Horizontal swipe handlers: left goes to the next item, right goes back. */
export function useSwipe(onNext: () => void, onPrevious: () => void) {
  const [touchStart, setTouchStart] = useState<number | null>(null);

  const onTouchStart = (event: TouchEvent) => {
    setTouchStart(event.targetTouches[0].clientX);
  };

  const onTouchEnd = (event: TouchEvent) => {
    if (touchStart === null) return;
    const distance = touchStart - event.changedTouches[0].clientX;
    if (distance > SWIPE_THRESHOLD_PX) onNext();
    else if (distance < -SWIPE_THRESHOLD_PX) onPrevious();
    setTouchStart(null);
  };

  return { onTouchStart, onTouchEnd };
}

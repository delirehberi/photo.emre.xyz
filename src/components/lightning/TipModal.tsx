/** The photo tip payment screen. */

import { Dialog, DialogContent } from '@/components/ui/dialog';
import type { TipRun } from '@/lib/lightning/tip-run';
import type { TipRecipient } from '@/lib/nostr/tip-recipients';
import { photoKey } from '@/lib/nostr/photo-link';
import type { PhotoMetadata } from '@/lib/nostr/types';
import { TipProgress } from './TipProgress';
import { TipSetup } from './TipSetup';
import type { TipRuns } from './useTipRuns';

export interface TipTarget {
  photo: PhotoMetadata;
  recipients: TipRecipient[];
}

interface TipModalProps {
  /** The photo being tipped, fixed while the screen is open */
  target: TipTarget | null;
  runs: TipRuns;
  onClose: () => void;
}

/** The viewer behind must not turn the page on keys or swipes in here. */
const stopPropagation = (event: { stopPropagation: () => void }) =>
  event.stopPropagation();

export function TipModal({ target, runs, onClose }: TipModalProps) {
  if (!target) return null;
  const key = photoKey(target.photo);
  const run: TipRun | undefined = runs.get(key);

  return (
    <Dialog open onOpenChange={(open) => !open && onClose()}>
      <DialogContent
        className="max-h-[90dvh] max-w-md overflow-y-auto border-zinc-200 bg-white text-zinc-900 p-5 sm:rounded-2xl shadow-2xl"
        onKeyDown={stopPropagation}
        onTouchStart={stopPropagation}
        onTouchEnd={stopPropagation}
      >
        {run ? (
          <TipProgress
            run={run}
            onClose={onClose}
            onReset={() => runs.set(key, null)}
          />
        ) : (
          <TipSetup
            photo={target.photo}
            recipients={target.recipients}
            onStart={(started) => runs.set(key, started)}
          />
        )}
      </DialogContent>
    </Dialog>
  );
}

import { useCallback, useEffect, useRef, useState } from 'react';
import type { TipRun } from '@/lib/lightning/tip-run';

/** Tips started on this page, by photo hash. */
export interface TipRuns {
  get: (photoSha256: string) => TipRun | undefined;
  set: (photoSha256: string, run: TipRun | null) => void;
}

/**
 * Keeps every tip while the page is open, so closing the payment screen or the
 * viewer never forgets who was already paid.
 */
export function useTipRuns(): TipRuns {
  const [runs, setRuns] = useState<ReadonlyMap<string, TipRun>>(new Map());
  const latest = useRef(runs);
  latest.current = runs;

  useEffect(() => () => latest.current.forEach((run) => run.dispose()), []);

  const get = useCallback((sha256: string) => runs.get(sha256), [runs]);
  const set = useCallback((sha256: string, run: TipRun | null) => {
    latest.current.get(sha256)?.dispose();
    setRuns((known) => {
      const next = new Map(known);
      if (run) next.set(sha256, run);
      else next.delete(sha256);
      return next;
    });
  }, []);

  return { get, set };
}

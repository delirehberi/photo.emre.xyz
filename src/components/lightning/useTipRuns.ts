import { useCallback, useEffect, useRef, useState } from 'react';
import type { TipRun } from '@/lib/lightning/tip-run';

/** Tips started on this page, by `photoKey`: hash and uploader. */
export interface TipRuns {
  get: (key: string) => TipRun | undefined;
  set: (key: string, run: TipRun | null) => void;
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

  const get = useCallback((key: string) => runs.get(key), [runs]);
  const set = useCallback((key: string, run: TipRun | null) => {
    latest.current.get(key)?.dispose();
    setRuns((known) => {
      const next = new Map(known);
      if (run) next.set(key, run);
      else next.delete(key);
      return next;
    });
  }, []);

  return { get, set };
}

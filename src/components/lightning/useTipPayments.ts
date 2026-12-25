import { useSyncExternalStore } from 'react';
import type { TipPayment, TipRun } from '@/lib/lightning/tip-run';

export function useTipPayments(run: TipRun): readonly TipPayment[] {
  return useSyncExternalStore(run.subscribe, run.getPayments, run.getPayments);
}

/** Pulsing "waiting for the zap receipt" hint under an invoice. */

import { useI18n } from '@/lib/i18n/context';

export function AwaitingReceipt() {
  const { t } = useI18n();

  return (
    <div className="flex items-center gap-1.5 text-[11px] text-zinc-500">
      <span className="relative flex h-2 w-2">
        <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-amber-400 opacity-75"></span>
        <span className="relative inline-flex rounded-full h-2 w-2 bg-amber-500"></span>
      </span>
      <span>{t.lightning.awaitingRelay}</span>
    </div>
  );
}

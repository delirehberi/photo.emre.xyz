/** Every recipient of a tip and how their payment stands. */

import { AlertCircle, CheckCircle2, CircleDashed } from 'lucide-react';
import { Button } from '@/components/ui/button';
import type { TipDictionary } from '@/lib/i18n/tip';
import { isConfirmable } from '@/lib/lightning/tip-invoice';
import type { TipPayment } from '@/lib/lightning/tip-run';
import { addressLabel } from './tip-text';

interface TipStatusListProps {
  text: TipDictionary;
  payments: readonly TipPayment[];
  /** Index of the payment on screen; offers no button */
  current?: number;
  onSelect?: (index: number) => void;
}

function statusLabel(
  text: TipDictionary,
  { status, invoice }: TipPayment,
): string {
  // An open invoice nobody can confirm may well have been paid.
  if (status === 'ready' && invoice && !isConfirmable(invoice)) {
    return text.checkWallet;
  }
  return text.status[status];
}

function actionLabel(
  text: TipDictionary,
  { status }: TipPayment,
): string | null {
  if (status === 'sent') return text.showInvoice;
  const open = ['waiting', 'ready', 'failed'].includes(status);
  return open ? text.pay : null;
}

function StatusIcon({ status }: Pick<TipPayment, 'status'>) {
  if (status === 'paid') {
    return <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-600" />;
  }
  if (status === 'failed' || status === 'unpayable') {
    return <AlertCircle className="h-4 w-4 shrink-0 text-rose-600" />;
  }
  return <CircleDashed className="h-4 w-4 shrink-0 text-amber-500" />;
}

export function TipStatusList({
  text,
  payments,
  current,
  onSelect,
}: TipStatusListProps) {
  return (
    <ul className="divide-y divide-zinc-200/80 rounded-xl border border-zinc-200 bg-zinc-50 text-left text-xs text-zinc-900">
      {payments.map((payment, index) => {
        const { recipient, sats, status } = payment;
        const action = onSelect && actionLabel(text, payment);
        return (
          <li key={index} className="flex items-center gap-2 px-3 py-2">
            <StatusIcon status={status} />
            <div className="min-w-0 flex-1">
              <span className="block font-bold break-words">
                {recipient.name} · {sats} sats
              </span>
              <span className="block truncate font-mono text-[11px] text-zinc-500">
                {addressLabel(recipient.lightningAddress)}
              </span>
            </div>
            <span className="text-[11px] text-zinc-600">
              {statusLabel(text, payment)}
            </span>
            {action && index !== current && (
              <Button
                variant="outline"
                size="sm"
                className="h-6 px-2 text-[11px] border-zinc-200 text-zinc-800 hover:bg-zinc-100"
                onClick={() => onSelect(index)}
              >
                {action}
              </Button>
            )}
          </li>
        );
      })}
    </ul>
  );
}

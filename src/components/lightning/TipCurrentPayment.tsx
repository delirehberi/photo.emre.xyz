/** Paying the invoice of one recipient. */

import { Button } from '@/components/ui/button';
import { useI18n } from '@/lib/i18n/context';
import { TIP_TEXT } from '@/lib/i18n/tip';
import { isConfirmable } from '@/lib/lightning/tip-invoice';
import type { TipPayment, TipRun } from '@/lib/lightning/tip-run';
import { isWebLNAvailable } from '@/lib/lightning/webln';
import { AwaitingReceipt } from './AwaitingReceipt';
import { PaymentError } from './PaymentError';
import { PaymentMethods } from './PaymentMethods';
import { addressLabel, failureMessage, fill } from './tip-text';

interface TipCurrentPaymentProps {
  run: TipRun;
  payment: TipPayment;
  index: number;
  /** "Payment 1 of 2": where this one stands among those that can be paid */
  position: { index: number; count: number };
}

export function TipCurrentPayment({
  run,
  payment,
  index,
  position,
}: TipCurrentPaymentProps) {
  const { t, locale } = useI18n();
  const text = TIP_TEXT[locale];
  const { recipient, sats, status, invoice } = payment;
  const { name } = recipient;
  const failed = status === 'failed';
  const failure = failureMessage(text, payment);
  const canReport = invoice && (status === 'ready' || failed);

  return (
    <div className="space-y-3">
      <div>
        <h3 className="text-sm font-bold text-zinc-950 break-words">
          {position.count > 1
            ? fill(text.paymentOf, { ...position, name, sats })
            : `${name} · ${sats} sats`}
        </h3>
        <p className="truncate font-mono text-[11px] text-zinc-500">
          {addressLabel(recipient.lightningAddress)}
        </p>
      </div>

      {failure && (
        <PaymentError
          message={failure}
          onRetry={invoice ? undefined : () => run.prepare(index)}
        />
      )}

      {(invoice || !failed) && (
        <PaymentMethods
          invoice={invoice?.bolt11 ?? null}
          preparing={status === 'waiting' || status === 'preparing'}
          disabled={status === 'paying'}
          payLabel={fill(text.payButton, { sats })}
          defaultTab={isWebLNAvailable() ? 'webln' : 'qr'}
          onPay={(_method, pay) => run.payAll(pay, index)}
          status={
            invoice && isConfirmable(invoice) ? (
              <AwaitingReceipt />
            ) : (
              <span className="text-[11px] text-zinc-500">
                {text.checkWallet}
              </span>
            )
          }
        />
      )}

      {canReport && (
        <div className="flex gap-2">
          <Button
            variant="outline"
            size="sm"
            className="flex-1 text-xs border-zinc-200 text-zinc-800 hover:bg-zinc-100"
            onClick={() => run.markSent(index)}
          >
            {text.iPaid}
          </Button>
          {failed && (
            <Button
              variant="outline"
              size="sm"
              className="text-xs border-zinc-200 text-zinc-800 hover:bg-zinc-100"
              onClick={() => run.renewInvoice(index)}
            >
              {text.newInvoice}
            </Button>
          )}
        </div>
      )}
      <span className="sr-only" role="status">
        {t.lightning.title}: {name}, {text.status[status]}
      </span>
    </div>
  );
}

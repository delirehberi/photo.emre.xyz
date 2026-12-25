/** The payments of a started tip, one at a time, with all their states. */

import { useEffect, useState } from 'react';
import { CheckCircle2 } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { useI18n } from '@/lib/i18n/context';
import { TIP_TEXT, type TipDictionary } from '@/lib/i18n/tip';
import {
  currentPaymentIndex,
  isUnfinished,
  type TipPayment,
  type TipRun,
} from '@/lib/lightning/tip-run';
import { PaymentHeader } from './PaymentHeader';
import { TipCurrentPayment } from './TipCurrentPayment';
import { TipStatusList } from './TipStatusList';
import { useTipPayments } from './useTipPayments';
import { fill } from './tip-text';

interface TipProgressProps {
  run: TipRun;
  onClose: () => void;
  /** Forgets this tip so another amount can be chosen */
  onReset: () => void;
}

function useCurrentPayment(run: TipRun) {
  const payments = useTipPayments(run);
  const [selected, setSelected] = useState<number | null>(null);
  const current = currentPaymentIndex(payments, selected);
  const status = payments[current]?.status;

  useEffect(() => {
    if (status === 'waiting') run.prepare(current);
  }, [run, current, status]);
  // Closing the screen starts no further wallet payment.
  useEffect(() => () => run.stop(), [run]);

  const select = (index: number) => {
    run.reopen(index);
    setSelected(index);
  };
  return { payments, current, select };
}

function Unpayable({
  text,
  payments,
}: {
  text: TipDictionary;
  payments: readonly TipPayment[];
}) {
  return payments
    .filter(({ status }) => status === 'unpayable')
    .map(({ recipient: { name }, sats }, index) => (
      <p key={index} className="text-[11px] text-rose-700 break-words">
        {fill(text.cannotReceive, { name, sats })}
      </p>
    ));
}

function TipDone({
  text,
  allPaid,
  onClose,
  onReset,
}: Omit<TipProgressProps, 'run'> & {
  text: TipDictionary;
  allPaid: boolean;
}) {
  const { t } = useI18n();

  return (
    <div className="space-y-3 text-center">
      {allPaid && <CheckCircle2 className="mx-auto h-8 w-8 text-emerald-600" />}
      <p className="text-sm font-bold text-zinc-900">
        {allPaid ? text.allPaid : text.allSent}
      </p>
      <Button
        size="sm"
        className="w-full text-xs font-semibold bg-zinc-900 hover:bg-zinc-800 text-white"
        onClick={onClose}
      >
        {t.lightning.closeBtn}
      </Button>
      <Button
        variant="ghost"
        size="sm"
        className="w-full text-xs text-zinc-600"
        onClick={onReset}
      >
        {text.tipAgain}
      </Button>
    </div>
  );
}

export function TipProgress({ run, onClose, onReset }: TipProgressProps) {
  const { locale } = useI18n();
  const text = TIP_TEXT[locale];
  const { payments, current, select } = useCurrentPayment(run);
  const payable = payments.filter(({ status }) => status !== 'unpayable');
  const totalSats = payments.reduce((sum, { sats }) => sum + sats, 0);
  const payableSats = payable.reduce((sum, { sats }) => sum + sats, 0);
  const committed = payments.some(({ status }) =>
    ['paying', 'paid', 'sent'].includes(status),
  );

  return (
    <div className="space-y-3 text-xs">
      <PaymentHeader
        title={text.title}
        description={
          payableSats < totalSats
            ? fill(text.willPay, { sats: payableSats, total: totalSats })
            : text.description
        }
        amountSats={payableSats}
      />
      <TipStatusList
        text={text}
        payments={payments}
        current={current}
        onSelect={select}
      />
      <Unpayable text={text} payments={payments} />

      {payments.some(isUnfinished) ? (
        <TipCurrentPayment
          key={current}
          run={run}
          payment={payments[current]}
          index={current}
          position={{
            index: payable.indexOf(payments[current]) + 1,
            count: payable.length,
          }}
        />
      ) : (
        <TipDone
          text={text}
          allPaid={payable.every(({ status }) => status === 'paid')}
          onClose={onClose}
          onReset={onReset}
        />
      )}

      {!committed && (
        <Button
          variant="ghost"
          size="sm"
          className="w-full text-xs text-zinc-600"
          onClick={onReset}
        >
          {text.changeAmount}
        </Button>
      )}
    </div>
  );
}

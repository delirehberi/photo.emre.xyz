/** Choosing the amount of a tip, before any invoice is requested. */

import { useEffect, useRef, useState } from 'react';
import { Loader2 } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { useAuth } from '@/lib/nostr/auth/context';
import { useI18n } from '@/lib/i18n/context';
import { TIP_TEXT, type TipDictionary } from '@/lib/i18n/tip';
import { createTipInvoice, watchTipInvoice } from '@/lib/lightning/tip-invoice';
import { planTip, type TipLimitProblem } from '@/lib/lightning/tip-plan';
import { TipRun } from '@/lib/lightning/tip-run';
import type { TipRecipient } from '@/lib/nostr/tip-recipients';
import type { PhotoMetadata } from '@/lib/nostr/types';
import { AmountPicker } from './AmountPicker';
import { PaymentError } from './PaymentError';
import { PaymentHeader } from './PaymentHeader';
import { addressLabel, fill } from './tip-text';

const DEFAULT_TIP_SATS = 100;

interface TipSetupProps {
  photo: PhotoMetadata;
  recipients: TipRecipient[];
  onStart: (run: TipRun) => void;
}

function problemMessage(text: TipDictionary, problem: TipLimitProblem) {
  const { kind, name, sats, limitSats } = problem;
  return fill(text[kind], { name, sats, limit: limitSats });
}

/** Turns the amount into a run of payments, once every limit allows it. */
function useStartTip({ photo, recipients, onStart }: TipSetupProps) {
  const { signer } = useAuth();
  const { locale } = useI18n();
  const text = TIP_TEXT[locale];
  const [checking, setChecking] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const open = useRef(true);

  useEffect(() => {
    open.current = true;
    return () => {
      open.current = false;
    };
  }, []);

  const start = async (totalSats: number) => {
    if (!Number.isSafeInteger(totalSats) || totalSats < 1) {
      setError(text.invalidAmount);
      return;
    }
    setChecking(true);
    setError(null);
    const plan = await planTip(recipients, totalSats);
    // Closed while checking: the payer did not go on, so start nothing.
    if (!open.current) return;
    setChecking(false);
    if (!plan.ok) {
      setError(problemMessage(text, plan.problem));
      return;
    }
    const context = {
      memo: text.memo,
      signer,
      photo: {
        photoEventId: photo.eventId ?? photo.id,
        albumCoordinate: photo.albumCoordinate || undefined,
        photoSha256: photo.sha256,
      },
    };
    onStart(
      new TipRun(plan.payments, {
        createInvoice: (recipient, sats) =>
          createTipInvoice(recipient, sats, context),
        watchInvoice: watchTipInvoice,
      }),
    );
  };

  return { start, checking, error };
}

function RecipientList({ recipients }: Pick<TipSetupProps, 'recipients'>) {
  const { locale } = useI18n();
  const percent = new Intl.NumberFormat(locale, {
    style: 'percent',
    maximumFractionDigits: 0,
  });

  return (
    <ul className="space-y-1 rounded-xl border border-zinc-200/80 bg-zinc-50 p-3">
      {recipients.map((recipient, index) => (
        <li key={index} className="flex items-baseline justify-between gap-2">
          <div className="min-w-0">
            <span className="block text-xs font-bold text-zinc-900 break-words">
              {recipient.name}
            </span>
            <span className="block truncate font-mono text-[11px] text-zinc-500">
              {addressLabel(recipient.lightningAddress)}
            </span>
          </div>
          <span className="font-mono text-xs text-zinc-600">
            {percent.format(recipient.share)}
          </span>
        </li>
      ))}
    </ul>
  );
}

export function TipSetup(props: TipSetupProps) {
  const { locale } = useI18n();
  const text = TIP_TEXT[locale];
  const [preset, setPreset] = useState<number | null>(DEFAULT_TIP_SATS);
  const [custom, setCustom] = useState('');
  const { start, checking, error } = useStartTip(props);
  const totalSats = preset ?? (Number(custom) || 0);

  return (
    <form
      noValidate
      className="space-y-4 text-xs"
      onSubmit={(event) => {
        event.preventDefault();
        start(totalSats);
      }}
    >
      <PaymentHeader
        title={text.title}
        description={text.description}
        amountSats={totalSats}
      />
      <RecipientList recipients={props.recipients} />
      {error && <PaymentError message={error} />}
      <AmountPicker
        label={text.amountLabel}
        placeholder={text.customPlaceholder}
        preset={preset}
        custom={custom}
        onPreset={setPreset}
        onCustom={(value) => {
          setPreset(null);
          setCustom(value);
        }}
      />
      <Button
        type="submit"
        className="w-full gap-2 text-xs font-semibold bg-zinc-900 hover:bg-zinc-800 text-white"
        disabled={checking}
      >
        {checking && <Loader2 className="h-4 w-4 animate-spin" />}
        {checking ? text.checking : text.continue}
      </Button>
    </form>
  );
}

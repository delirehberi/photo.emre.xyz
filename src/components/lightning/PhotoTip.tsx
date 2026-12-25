/**
 * The tip button under a photo: who gets the sats, and after a tip, which
 * payments went through.
 */

import { useState, type ReactNode } from 'react';
import { Zap } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { useI18n } from '@/lib/i18n/context';
import { TIP_TEXT } from '@/lib/i18n/tip';
import type { TipRun } from '@/lib/lightning/tip-run';
import type {
  ProfilesByPubkey,
  TipRecipient,
} from '@/lib/nostr/tip-recipients';
import { photoKey } from '@/lib/nostr/photo-link';
import type { PhotoMetadata } from '@/lib/nostr/types';
import { TipModal, type TipTarget } from './TipModal';
import { TipStatusList } from './TipStatusList';
import { useTipPayments } from './useTipPayments';
import type { TipRuns } from './useTipRuns';
import { tipButtonLabel, tipDestination } from './tip-text';

export interface PhotoTipOptions {
  runs: TipRuns;
  organizerPubkey?: string;
}

interface PhotoTipProps extends PhotoTipOptions {
  photo: PhotoMetadata;
  profiles: ProfilesByPubkey;
  /** Empty when nobody may be paid */
  recipients: TipRecipient[];
  /** The split line, shown between the button and the destination */
  children?: ReactNode;
}

function TipSummary({ run }: { run: TipRun }) {
  const { locale } = useI18n();
  const text = TIP_TEXT[locale];
  const payments = useTipPayments(run);

  return (
    <div className="mx-auto mt-2 max-h-[20vh] max-w-sm overflow-y-auto">
      <p className="pb-1 text-xs font-semibold text-zinc-300">{text.yourTip}</p>
      <TipStatusList text={text} payments={payments} />
    </div>
  );
}

export function PhotoTip({
  photo,
  profiles,
  recipients,
  runs,
  organizerPubkey,
  children,
}: PhotoTipProps) {
  const { locale } = useI18n();
  const text = TIP_TEXT[locale];
  const [target, setTarget] = useState<TipTarget | null>(null);
  const run = runs.get(photoKey(photo));
  const payable = recipients.some((r) => r.lightningAddress);

  return (
    <>
      {payable && (
        <Button
          size="sm"
          className="my-1.5 h-auto min-h-8 max-w-full gap-2 whitespace-normal rounded-xl bg-amber-500 px-3.5 py-1.5 text-xs font-semibold text-zinc-950 hover:bg-amber-400"
          onClick={() => setTarget({ photo, recipients })}
        >
          <Zap className="h-4 w-4 shrink-0" />
          <span>{tipButtonLabel(text, photo.credit, recipients)}</span>
        </Button>
      )}
      {children}
      {payable && (
        <p className="text-[11px] text-zinc-400">
          {tipDestination(text, recipients, {
            organizer: { pubkey: organizerPubkey, profiles },
            locale,
          })}
        </p>
      )}
      {run && <TipSummary run={run} />}
      <TipModal target={target} runs={runs} onClose={() => setTarget(null)} />
    </>
  );
}

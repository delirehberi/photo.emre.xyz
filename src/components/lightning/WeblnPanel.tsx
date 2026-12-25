/** Pay with a WebLN browser extension. */

import { Loader2, QrCode, Zap } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { useI18n } from '@/lib/i18n/context';

interface WeblnPanelProps {
  available: boolean;
  paying: boolean;
  disabled: boolean;
  payLabel: string;
  onPay: () => void;
  onShowQr: () => void;
}

export function WeblnPanel({
  available,
  paying,
  disabled,
  payLabel,
  onPay,
  onShowQr,
}: WeblnPanelProps) {
  const { t } = useI18n();

  if (!available) {
    return (
      <div className="rounded-xl border border-zinc-200 bg-zinc-50/70 p-4 space-y-3 text-center">
        <p className="text-xs text-zinc-600 leading-relaxed">
          {t.lightning.weblnNotFound}
        </p>
        <Button
          variant="outline"
          size="sm"
          className="w-full text-xs border-zinc-200 text-zinc-800 hover:bg-zinc-100 cursor-pointer"
          onClick={onShowQr}
        >
          <QrCode className="h-3.5 w-3.5 mr-1.5" />
          {t.lightning.payQrInstead}
        </Button>
      </div>
    );
  }

  return (
    <div className="rounded-xl border border-zinc-200 bg-zinc-50/70 p-4 space-y-3 text-center">
      <div className="flex items-center justify-center gap-2 text-xs font-semibold text-zinc-900">
        <Zap className="h-4 w-4 text-amber-500" />
        <span>{t.lightning.weblnDetected}</span>
      </div>
      <p className="text-xs text-zinc-600 leading-relaxed">
        {t.lightning.weblnDesc}
      </p>
      <Button
        variant="default"
        size="default"
        className="w-full gap-2 text-xs font-semibold shadow-xs bg-zinc-900 hover:bg-zinc-800 text-white cursor-pointer"
        onClick={onPay}
        disabled={paying || disabled}
      >
        {paying ? (
          <Loader2 className="h-4 w-4 animate-spin" />
        ) : (
          <Zap className="h-4 w-4 text-amber-400" />
        )}
        {paying ? t.lightning.weblnConfirming : payLabel}
      </Button>
    </div>
  );
}

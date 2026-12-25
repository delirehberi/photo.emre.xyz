/** Pay with a connected NWC (NIP-47) wallet, or connect one. */

import { Loader2, Wallet } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { useI18n } from '@/lib/i18n/context';
import type { useWalletStorage } from '@/lib/security/use-wallet-storage';

interface NwcPanelProps {
  wallet: ReturnType<typeof useWalletStorage>;
  paying: boolean;
  disabled: boolean;
  payLabel: string;
  onPay: () => void;
}

export function NwcPanel({
  wallet,
  paying,
  disabled,
  payLabel,
  onPay,
}: NwcPanelProps) {
  const { t } = useI18n();
  const { nwcConfig, nwcSaveError } = wallet;

  if (!nwcConfig) return <NwcConnectForm wallet={wallet} />;

  return (
    <div className="rounded-xl border border-zinc-200 bg-zinc-50/70 p-4 space-y-3">
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-2 text-xs font-semibold text-zinc-900">
          <Wallet className="h-4 w-4 text-indigo-500" />
          <span>{t.lightning.nwcConnected}</span>
        </div>
        <Button
          variant="ghost"
          size="sm"
          className="h-6 px-1.5 text-[11px] text-zinc-500 hover:text-rose-600 cursor-pointer"
          onClick={wallet.handleDisconnectNWC}
        >
          {t.lightning.nwcDisconnect}
        </Button>
      </div>

      <div className="rounded-xl border border-zinc-200 bg-white p-2.5 text-[11px] font-mono text-zinc-700 truncate">
        Wallet: {nwcConfig.walletPubkey.slice(0, 16)}...
      </div>
      {nwcSaveError && (
        <p className="text-[11px] text-rose-600 font-medium">{nwcSaveError}</p>
      )}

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
          <Wallet className="h-4 w-4 text-indigo-400" />
        )}
        {paying ? t.lightning.nwcExecuting : payLabel}
      </Button>
    </div>
  );
}

function NwcConnectForm({ wallet }: Pick<NwcPanelProps, 'wallet'>) {
  const { t } = useI18n();

  return (
    <form onSubmit={wallet.handleSaveNWC} className="space-y-3">
      <div className="space-y-1.5">
        <label className="text-xs font-semibold text-zinc-800">
          {t.lightning.nwcLabel}
        </label>
        <input
          type="password"
          required
          placeholder={t.lightning.nwcPlaceholder}
          value={wallet.nwcInputUri}
          onChange={(e) => wallet.setNwcInputUri(e.target.value)}
          className="w-full rounded-xl border border-zinc-200 bg-zinc-50/50 px-3.5 py-2 text-xs text-zinc-900 placeholder-zinc-400 focus:bg-white focus:border-zinc-900 focus:ring-1 focus:ring-zinc-900 focus:outline-none font-mono transition-colors"
        />
      </div>

      {wallet.nwcSaveError && (
        <p className="text-[11px] text-rose-600 font-medium">
          {wallet.nwcSaveError}
        </p>
      )}

      <Button
        type="submit"
        variant="default"
        size="sm"
        className="w-full text-xs font-semibold shadow-xs bg-zinc-900 hover:bg-zinc-800 text-white cursor-pointer"
      >
        {t.lightning.nwcSaveBtn}
      </Button>
    </form>
  );
}

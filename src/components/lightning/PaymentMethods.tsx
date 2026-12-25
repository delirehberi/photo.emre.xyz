/** The WebLN, NWC and QR tabs that pay one invoice. */

import { useState, type ReactNode } from 'react';
import { QrCode, Wallet, Zap } from 'lucide-react';
import { Tabs, TabsList, TabsTrigger, TabsContent } from '@/components/ui/tabs';
import { useI18n } from '@/lib/i18n/context';
import { payWithNWC } from '@/lib/lightning/nwc';
import { isWebLNAvailable, payWithWebLN } from '@/lib/lightning/webln';
import { useWalletStorage } from '@/lib/security/use-wallet-storage';
import { InvoiceQrPanel } from './InvoiceQrPanel';
import { NwcPanel } from './NwcPanel';
import { WeblnPanel } from './WeblnPanel';

export type WalletMethod = 'webln' | 'nwc';
export type PaymentTab = WalletMethod | 'qr';

/** Pays one invoice with the chosen wallet and returns the preimage. */
export type WalletPay = (bolt11: string) => Promise<string>;

interface PaymentMethodsProps {
  invoice: string | null;
  preparing: boolean;
  /** Blocks the wallet buttons while a payment runs elsewhere */
  disabled?: boolean;
  payLabel: string;
  onPay: (method: WalletMethod, pay: WalletPay) => Promise<void>;
  defaultTab?: PaymentTab;
  status?: ReactNode;
  footer?: ReactNode;
}

export function PaymentMethods({
  invoice,
  preparing,
  disabled = false,
  payLabel,
  onPay,
  defaultTab = 'webln',
  status,
  footer,
}: PaymentMethodsProps) {
  const { t } = useI18n();
  const wallet = useWalletStorage(true);
  const [activeTab, setActiveTab] = useState<PaymentTab>(defaultTab);
  const [paying, setPaying] = useState<WalletMethod | null>(null);
  const [hasWebLN] = useState(isWebLNAvailable);

  const pay = async (method: WalletMethod, walletPay: WalletPay) => {
    setPaying(method);
    try {
      await onPay(method, walletPay);
    } finally {
      setPaying(null);
    }
  };
  const payWebLN = () =>
    pay('webln', async (bolt11) => (await payWithWebLN(bolt11)).preimage);
  const payNWC = () => {
    const config = wallet.nwcConfig;
    if (!config) return;
    pay('nwc', async (bolt11) => (await payWithNWC(config, bolt11)).preimage);
  };
  const unavailable = disabled || preparing || !invoice;

  return (
    <Tabs
      value={activeTab}
      onValueChange={(value) => setActiveTab(value as PaymentTab)}
      className="w-full pt-1"
    >
      <TabsList className="grid grid-cols-3 w-full bg-zinc-100/90 p-1 border border-zinc-200/80">
        <TabsTrigger value="webln" className="text-xs gap-1.5">
          <Zap className="h-3.5 w-3.5 text-amber-500" />
          {t.lightning.tabWebln}
        </TabsTrigger>
        <TabsTrigger value="nwc" className="text-xs gap-1.5">
          <Wallet className="h-3.5 w-3.5 text-indigo-500" />
          {t.lightning.tabNwc}
        </TabsTrigger>
        <TabsTrigger value="qr" className="text-xs gap-1.5">
          <QrCode className="h-3.5 w-3.5 text-emerald-600" />
          {t.lightning.tabQr}
        </TabsTrigger>
      </TabsList>

      <TabsContent value="webln" className="space-y-3 pt-2">
        <WeblnPanel
          available={hasWebLN}
          paying={paying === 'webln'}
          disabled={unavailable}
          payLabel={payLabel}
          onPay={payWebLN}
          onShowQr={() => setActiveTab('qr')}
        />
      </TabsContent>

      <TabsContent value="nwc" className="space-y-3 pt-2">
        <NwcPanel
          wallet={wallet}
          paying={paying === 'nwc'}
          disabled={unavailable}
          payLabel={`${payLabel} (NWC)`}
          onPay={payNWC}
        />
      </TabsContent>

      <TabsContent value="qr" className="space-y-3 pt-2">
        <InvoiceQrPanel
          invoice={invoice}
          preparing={preparing}
          status={status}
          footer={footer}
        />
      </TabsContent>
    </Tabs>
  );
}

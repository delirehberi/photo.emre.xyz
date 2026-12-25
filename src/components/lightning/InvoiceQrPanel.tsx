/** An invoice as QR code, copyable text and wallet link. */

import { useEffect, useState, type ReactNode } from 'react';
import { Check, Copy, ExternalLink, Loader2 } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { useI18n } from '@/lib/i18n/context';
import { generateInvoiceQrDataUrl } from '@/lib/lightning/lnurl';

const COPIED_HINT_MS = 2000;

interface InvoiceQrPanelProps {
  invoice: string | null;
  preparing: boolean;
  /** Shown beside the wallet link, such as a waiting indicator */
  status?: ReactNode;
  footer?: ReactNode;
}

function useQrDataUrl(invoice: string | null): string | null {
  const [qr, setQr] = useState<{ invoice: string; url: string } | null>(null);

  useEffect(() => {
    if (!invoice) return;
    let current = true;
    generateInvoiceQrDataUrl(invoice)
      .then((url) => {
        if (current) setQr({ invoice, url });
      })
      .catch((error) => {
        // The invoice text and wallet link below still work.
        console.warn('Could not draw the invoice QR code:', error);
      });
    return () => {
      current = false;
    };
  }, [invoice]);

  // Never show the QR code of an earlier invoice.
  return qr && qr.invoice === invoice ? qr.url : null;
}

export function InvoiceQrPanel({
  invoice,
  preparing,
  status,
  footer,
}: InvoiceQrPanelProps) {
  const { t } = useI18n();
  const qrDataUrl = useQrDataUrl(invoice);
  const [copied, setCopied] = useState(false);

  if (preparing) {
    return (
      <div className="py-10 text-center space-y-2">
        <Loader2 className="h-6 w-6 animate-spin mx-auto text-amber-500" />
        <p className="text-xs text-zinc-500">{t.lightning.generatingInvoice}</p>
      </div>
    );
  }
  if (!invoice) return null;

  const handleCopy = () => {
    if (typeof navigator === 'undefined' || !navigator.clipboard) return;
    navigator.clipboard.writeText(invoice);
    setCopied(true);
    setTimeout(() => setCopied(false), COPIED_HINT_MS);
  };

  return (
    <div className="space-y-3 text-center">
      {qrDataUrl && (
        <div className="mx-auto w-[200px] rounded-2xl border border-zinc-200 bg-white p-3 shadow-xs">
          <img
            src={qrDataUrl}
            alt="Lightning Invoice QR Code"
            className="w-full h-auto rounded-lg"
          />
        </div>
      )}

      <div className="flex items-center gap-1.5">
        <input
          type="text"
          readOnly
          aria-label="BOLT11"
          value={invoice}
          className="w-full rounded-xl border border-zinc-200 bg-zinc-50/70 px-3 py-1.5 text-[11px] font-mono text-zinc-800 truncate focus:outline-none"
        />
        <Button
          type="button"
          variant="outline"
          size="sm"
          className="h-8 px-2.5 text-xs shrink-0 border-zinc-200 text-zinc-800 hover:bg-zinc-100 cursor-pointer"
          onClick={handleCopy}
        >
          {copied ? (
            <Check className="h-3.5 w-3.5 text-emerald-600" />
          ) : (
            <Copy className="h-3.5 w-3.5" />
          )}
        </Button>
      </div>

      <div className="flex items-center justify-between gap-2 text-xs pt-1">
        <a
          href={`lightning:${invoice}`}
          className="inline-flex items-center gap-1 text-amber-600 font-semibold hover:underline text-[11px]"
        >
          {t.lightning.openInWallet}
          <ExternalLink className="h-3 w-3" />
        </a>
        {status}
      </div>

      {footer}
    </div>
  );
}

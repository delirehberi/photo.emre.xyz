/**
 * Organization Direct Zap Modal Component
 * photo.emre.xyz
 *
 * Allows users to send NIP-57 Bitcoin Lightning zaps directly to an organization's
 * LUD-16 (Lightning Address) or LUD-06 (LNURL) with real-time on-relay receipt verification.
 */

import { useState, useEffect, useRef, useCallback } from 'react';
import { Dialog, DialogContent } from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { CheckCircle2, ShieldCheck, Building2, KeyRound } from 'lucide-react';
import { useAuth } from '@/lib/nostr/auth/context';
import { useI18n } from '@/lib/i18n/context';
import { createZapInvoice } from '@/lib/lightning/lnurl';
import { waitForZapReceipt } from '@/lib/lightning/settlement';
import type { PaymentProof } from '@/lib/lightning/types';
import type { OrganizationProfile } from '@/lib/nostr/types';
import { AuthModal } from '@/components/auth/AuthModal';
import { AwaitingReceipt } from './AwaitingReceipt';
import { AmountPicker } from './AmountPicker';
import { PaymentError } from './PaymentError';
import { PaymentHeader } from './PaymentHeader';
import {
  PaymentMethods,
  type WalletMethod,
  type WalletPay,
} from './PaymentMethods';

export interface OrgZapModalProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  org: OrganizationProfile;
}

export function OrgZapModal({ open, onOpenChange, org }: OrgZapModalProps) {
  const { user, signer } = useAuth();
  const { t } = useI18n();

  // Selected zap amount and comment
  const [amountSats, setAmountSats] = useState<number>(100);
  const [customAmountStr, setCustomAmountStr] = useState<string>('');
  const [isCustom, setIsCustom] = useState<boolean>(false);
  const [memo, setMemo] = useState<string>('');

  // Invoice state
  const [invoice, setInvoice] = useState<string | null>(null);
  const [zapRequestId, setZapRequestId] = useState<string | null>(null);
  const [generatingInvoice, setGeneratingInvoice] = useState<boolean>(false);

  // Settlement & progress state
  const [settledProof, setSettledProof] = useState<PaymentProof | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [authModalOpen, setAuthModalOpen] = useState<boolean>(false);

  const abortControllerRef = useRef<AbortController | null>(null);

  const effectiveAddress = org.lud16 || org.lud06 || '';

  // Initialize environment and reset state on open
  useEffect(() => {
    if (open) {
      setSettledProof(null);
      setErrorMessage(null);
      setInvoice(null);
      setZapRequestId(null);
    } else {
      if (abortControllerRef.current) {
        abortControllerRef.current.abort();
        abortControllerRef.current = null;
      }
    }
  }, [open]);

  // Generate Zap Invoice for current amount and memo
  const generateInvoice = useCallback(async () => {
    if (!open || !effectiveAddress || !signer || signer.type === 'readOnly') {
      return;
    }

    const currentAmount = isCustom
      ? Number.parseInt(customAmountStr, 10)
      : amountSats;

    if (!currentAmount || Number.isNaN(currentAmount) || currentAmount <= 0) {
      setErrorMessage('Lütfen geçerli bir satoshi miktarı giriniz.');
      return;
    }

    setGeneratingInvoice(true);
    setErrorMessage(null);

    // Abort previous on-relay listener if any
    if (abortControllerRef.current) {
      abortControllerRef.current.abort();
    }
    const abortController = new AbortController();
    abortControllerRef.current = abortController;

    try {
      const result = await createZapInvoice({
        signer,
        amountSats: currentAmount,
        action: 'organization_zap',
        recipientLud16: effectiveAddress,
        recipientPubkey: org.pubkey,
        memo: memo.trim() || `Zap to ${org.displayName || org.name} ⚡`,
      });

      setInvoice(result.bolt11);
      setZapRequestId(result.zap?.zapRequest.id ?? null);

      if (!result.zap) return;

      // Start zero-database on-relay listener for Kind 9735 Zap Receipt
      waitForZapReceipt({
        ...result.zap,
        bolt11: result.bolt11,
        expectedAmountSats: currentAmount,
        payerPubkey: user?.pubkey || '',
        signal: abortController.signal,
      })
        .then((proof) => {
          setSettledProof(proof);
        })
        .catch((err) => {
          if (!abortController.signal.aborted) {
            console.warn('On-relay zap listener status:', err);
          }
        });
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : String(err);
      setErrorMessage(`Zap faturası oluşturulamadı: ${msg}`);
    } finally {
      setGeneratingInvoice(false);
    }
  }, [
    open,
    effectiveAddress,
    signer,
    isCustom,
    customAmountStr,
    amountSats,
    org.pubkey,
    org.displayName,
    org.name,
    memo,
    user?.pubkey,
  ]);

  // Automatically request invoice when authenticated and amount is determined
  useEffect(() => {
    if (
      open &&
      effectiveAddress &&
      user &&
      signer &&
      signer.type !== 'readOnly'
    ) {
      const currentAmount = isCustom
        ? Number.parseInt(customAmountStr, 10)
        : amountSats;
      if (currentAmount && currentAmount > 0) {
        generateInvoice();
      }
    }
  }, [
    open,
    effectiveAddress,
    user,
    signer,
    amountSats,
    isCustom,
    generateInvoice,
    customAmountStr,
  ]);

  const currentEffectiveAmount = isCustom
    ? Number.parseInt(customAmountStr, 10) || 0
    : amountSats;

  const handlePay = async (method: WalletMethod, pay: WalletPay) => {
    if (!invoice) return;
    setErrorMessage(null);
    try {
      setSettledProof({
        method,
        preimage: await pay(invoice),
        bolt11: invoice,
        amountSats: currentEffectiveAmount || amountSats,
        settledAt: Math.floor(Date.now() / 1000),
        payerPubkey: user?.pubkey || '',
      });
    } catch (err: unknown) {
      setErrorMessage(err instanceof Error ? err.message : String(err));
    }
  };

  return (
    <>
      <Dialog open={open} onOpenChange={onOpenChange}>
        <DialogContent className="max-w-md border-zinc-200 bg-white text-zinc-900 p-6 sm:rounded-2xl shadow-2xl">
          <PaymentHeader
            title={t.org.zapModalTitle}
            description={t.org.zapModalDesc}
            amountSats={currentEffectiveAmount}
          />

          {/* Recipient Card */}
          <div className="flex items-center gap-3 p-3 rounded-xl bg-zinc-50 border border-zinc-200/80">
            {org.picture ? (
              <img
                src={org.picture}
                alt={org.displayName}
                className="h-9 w-9 rounded-full object-cover border border-zinc-200"
              />
            ) : (
              <div className="flex h-9 w-9 items-center justify-center rounded-full bg-zinc-100 text-zinc-500 border border-zinc-200">
                <Building2 className="h-4 w-4" />
              </div>
            )}
            <div className="min-w-0 flex-1">
              <div className="flex items-center gap-1.5">
                <span className="text-xs font-bold text-zinc-900 truncate">
                  {org.displayName || org.name}
                </span>
                {org.nip05 && (
                  <ShieldCheck className="h-3.5 w-3.5 text-amber-500 shrink-0" />
                )}
              </div>
              <span className="text-[11px] font-mono text-zinc-500 truncate block">
                {effectiveAddress}
              </span>
            </div>
          </div>

          {/* Unauthenticated State */}
          {!user && (
            <div className="py-6 text-center space-y-3">
              <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-full bg-amber-50 border border-amber-200 text-amber-600 shadow-xs">
                <KeyRound className="h-6 w-6" />
              </div>
              <div className="space-y-1">
                <h3 className="text-sm font-semibold text-zinc-900">
                  Nostr Hesabı Gerekli
                </h3>
                <p className="text-xs text-zinc-500 max-w-xs mx-auto leading-relaxed">
                  NIP-57 standardında imzalı bir zap gönderebilmek için lütfen
                  Nostr hesabınızla bağlanın.
                </p>
              </div>
              <Button
                variant="default"
                size="sm"
                className="text-xs gap-2 shadow-xs bg-zinc-900 text-white hover:bg-zinc-800"
                onClick={() => setAuthModalOpen(true)}
              >
                <KeyRound className="h-3.5 w-3.5" />
                <span>Nostr ile Bağlan</span>
              </Button>
            </div>
          )}

          {/* Settled State */}
          {user && settledProof && (
            <div className="py-4 space-y-4 text-center">
              <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-full bg-emerald-50 border border-emerald-200 text-emerald-600 shadow-xs">
                <CheckCircle2 className="h-6 w-6" />
              </div>
              <div className="space-y-1">
                <h3 className="text-sm font-bold text-emerald-800">
                  {t.org.zapSuccessTitle}
                </h3>
                <p className="text-xs text-zinc-600">
                  <strong>{settledProof.amountSats}</strong>{' '}
                  {t.org.zapSuccessDesc}
                </p>
              </div>

              {settledProof.preimage && (
                <div className="rounded-xl border border-zinc-200 bg-zinc-50/70 p-3 text-left space-y-1">
                  <span className="text-[10px] text-zinc-500 block uppercase font-mono tracking-wider font-semibold">
                    {t.lightning.preimageLabel}
                  </span>
                  <span className="font-mono text-[11px] text-zinc-800 break-all block">
                    {settledProof.preimage}
                  </span>
                </div>
              )}

              <Button
                variant="default"
                size="sm"
                className="w-full text-xs font-semibold shadow-xs bg-zinc-900 hover:bg-zinc-800 text-white"
                onClick={() => onOpenChange(false)}
              >
                {t.lightning.continueBtn}
              </Button>
            </div>
          )}

          {/* Standard Zap Payment Flow */}
          {user && !settledProof && (
            <div className="space-y-4 pt-1 text-xs">
              {errorMessage && (
                <PaymentError
                  message={errorMessage}
                  onRetry={generateInvoice}
                />
              )}

              <AmountPicker
                label={t.org.zapAmountLabel}
                placeholder={t.org.zapCustomPlaceholder}
                preset={isCustom ? null : amountSats}
                custom={customAmountStr}
                onPreset={(amount) => {
                  setIsCustom(false);
                  setAmountSats(amount);
                }}
                onCustom={(value) => {
                  setIsCustom(true);
                  setCustomAmountStr(value);
                }}
              />

              {/* Optional Memo */}
              <div className="space-y-1">
                <label className="font-semibold text-zinc-800 block">
                  {t.org.zapMemoLabel}
                </label>
                <input
                  type="text"
                  placeholder={t.org.zapMemoPlaceholder}
                  value={memo}
                  onChange={(e) => setMemo(e.target.value)}
                  className="w-full rounded-xl border border-zinc-200 bg-zinc-50 px-3 py-1.5 text-xs text-zinc-900 placeholder-zinc-400 focus:bg-white focus:border-zinc-900 focus:ring-1 focus:ring-zinc-900 focus:outline-none"
                />
              </div>

              <PaymentMethods
                invoice={invoice}
                preparing={generatingInvoice}
                payLabel={`${currentEffectiveAmount} Sat Zap Gönder`}
                onPay={handlePay}
                status={zapRequestId && <AwaitingReceipt />}
                footer={
                  zapRequestId && (
                    <div className="text-[10px] font-mono text-zinc-400 truncate pt-1 text-left border-t border-zinc-100">
                      Zap: {zapRequestId.slice(0, 16)}...
                    </div>
                  )
                }
              />
            </div>
          )}
        </DialogContent>
      </Dialog>

      <AuthModal
        open={authModalOpen}
        onOpenChange={setAuthModalOpen}
        defaultTab="extension"
      />
    </>
  );
}

/**
 * Text of the photo tip button and payment screen. Kept apart from the main
 * dictionaries, which are already far too long.
 */

import type { Locale } from './dictionary';
import type { TipPaymentStatus } from '../lightning/tip-run';

export interface TipDictionary {
  buttonPhoto: string;
  buttonUploader: string;
  buttonSplit: string;
  goesTo: string;
  goesToOrganizer: string;
  goesToNotOrganizer: string;
  cannotReceive: string;
  title: string;
  description: string;
  amountLabel: string;
  customPlaceholder: string;
  invalidAmount: string;
  continue: string;
  checking: string;
  belowMinimum: string;
  aboveMaximum: string;
  willPay: string;
  paymentOf: string;
  payButton: string;
  status: Record<TipPaymentStatus, string>;
  checkWallet: string;
  iPaid: string;
  pay: string;
  showInvoice: string;
  newInvoice: string;
  /** `{detail}` is the technical reason, which has no translation */
  invoiceFailed: string;
  paymentFailed: string;
  changeAmount: string;
  tipAgain: string;
  yourTip: string;
  allPaid: string;
  allSent: string;
  memo: string;
}

const en: TipDictionary = {
  buttonPhoto: 'Tip {name} for this photo',
  buttonUploader: 'Tip {name}, who uploaded this photo',
  buttonSplit: 'Tip for this photo',
  goesTo: 'Sats go directly to {names}',
  goesToOrganizer: 'Sats go directly to {names}, the organizer',
  goesToNotOrganizer: 'Sats go directly to {names}, not the organizer',
  cannotReceive:
    '{name} has no Lightning address. Their share ({sats} sats) is not sent to anyone.',
  title: 'Tip for this photo',
  description: 'Paid straight from your wallet. No account is needed.',
  amountLabel: 'Amount (Satoshis)',
  customPlaceholder: 'Custom sats amount',
  invalidAmount: 'Enter a whole number of sats.',
  continue: 'Continue',
  checking: 'Checking who can be paid...',
  belowMinimum:
    '{name} accepts at least {limit} sats, but their share would be {sats} sats. Raise the amount.',
  aboveMaximum:
    '{name} accepts at most {limit} sats, but their share would be {sats} sats. Lower the amount.',
  willPay: 'You pay {sats} of {total} sats.',
  paymentOf: 'Payment {index} of {count}: {name}, {sats} sats',
  payButton: 'Pay {sats} sats',
  status: {
    waiting: 'Not paid yet',
    preparing: 'Getting invoice...',
    ready: 'Not confirmed yet',
    paying: 'Paying...',
    paid: 'Paid',
    sent: 'Check your wallet',
    failed: 'Failed',
    unpayable: 'Cannot be paid',
  },
  checkWallet: 'Check your wallet',
  iPaid: 'I have paid this',
  pay: 'Pay',
  showInvoice: 'Show invoice',
  newInvoice: 'New invoice',
  invoiceFailed: 'Could not get an invoice for {name}. ({detail})',
  paymentFailed:
    'Your wallet reported a problem with the payment to {name}. Check your wallet before you pay again. ({detail})',
  changeAmount: 'Change amount',
  tipAgain: 'Send another tip',
  yourTip: 'Your tip',
  allPaid: 'Paid. Thank you!',
  allSent: 'Check your wallet to see that every payment went through.',
  memo: 'Tip for a photo ⚡',
};

const tr: TipDictionary = {
  buttonPhoto: 'Bu fotoğraf için {name} kişisine bahşiş gönder',
  buttonUploader: 'Bu fotoğrafı yükleyen {name} kişisine bahşiş gönder',
  buttonSplit: 'Bu fotoğraf için bahşiş gönder',
  goesTo: 'Satoshiler doğrudan şuraya gider: {names}',
  goesToOrganizer: 'Satoshiler doğrudan organizatöre gider: {names}',
  goesToNotOrganizer:
    'Satoshiler organizatöre değil, doğrudan şuraya gider: {names}',
  cannotReceive:
    '{name} için Lightning adresi yok. Payı ({sats} sats) kimseye gönderilmez.',
  title: 'Fotoğraf bahşişi',
  description: 'Doğrudan cüzdanınızdan ödenir. Hesap gerekmez.',
  amountLabel: 'Miktar (Satoshi)',
  customPlaceholder: 'Özel sats miktarı',
  invalidAmount: 'Tam sayı bir satoshi miktarı giriniz.',
  continue: 'Devam et',
  checking: 'Alıcılar kontrol ediliyor...',
  belowMinimum:
    '{name} en az {limit} sats kabul ediyor, payı ise {sats} sats. Miktarı artırın.',
  aboveMaximum:
    '{name} en fazla {limit} sats kabul ediyor, payı ise {sats} sats. Miktarı azaltın.',
  willPay: '{total} sats içinden {sats} sats ödersiniz.',
  paymentOf: 'Ödeme {index}/{count}: {name}, {sats} sats',
  payButton: '{sats} sats öde',
  status: {
    waiting: 'Henüz ödenmedi',
    preparing: 'Fatura alınıyor...',
    ready: 'Henüz onaylanmadı',
    paying: 'Ödeniyor...',
    paid: 'Ödendi',
    sent: 'Cüzdanınızı kontrol edin',
    failed: 'Başarısız',
    unpayable: 'Ödenemiyor',
  },
  checkWallet: 'Cüzdanınızı kontrol edin',
  iPaid: 'Bunu ödedim',
  pay: 'Öde',
  showInvoice: 'Faturayı göster',
  newInvoice: 'Yeni fatura',
  invoiceFailed: '{name} için fatura alınamadı. ({detail})',
  paymentFailed:
    'Cüzdanınız {name} için yapılan ödemede bir sorun bildirdi. Tekrar ödemeden önce cüzdanınızı kontrol edin. ({detail})',
  changeAmount: 'Miktarı değiştir',
  tipAgain: 'Yeni bahşiş gönder',
  yourTip: 'Bahşişiniz',
  allPaid: 'Ödendi. Teşekkürler!',
  allSent:
    'Tüm ödemelerin gerçekleştiğini görmek için cüzdanınızı kontrol edin.',
  memo: 'Fotoğraf bahşişi ⚡',
};

export const TIP_TEXT: Record<Locale, TipDictionary> = { en, tr };

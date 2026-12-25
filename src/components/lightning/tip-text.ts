/** Wording of the tip button, its destination line and payment names. */

import type { TipDictionary } from '@/lib/i18n/tip';
import type { TipPayment } from '@/lib/lightning/tip-run';
import type { Locale } from '@/lib/i18n/dictionary';
import { decodeLnurl } from '@/lib/lightning/lnurl';
import {
  profileLightningAddress,
  type ProfilesByPubkey,
  type TipRecipient,
} from '@/lib/nostr/tip-recipients';
import type { PhotoCredit } from '@/lib/nostr/types';

const RAW_LNURL_LENGTH = 20;

/**
 * Fills `{key}` placeholders in one pass, so text inside a value (a profile
 * name, say) is never read as a pattern or another placeholder.
 */
export function fill(
  template: string,
  values: Record<string, string | number>,
): string {
  return template.replace(/\{(\w+)\}/g, (placeholder, key: string) =>
    key in values ? String(values[key]) : placeholder,
  );
}

export function tipButtonLabel(
  text: TipDictionary,
  credit: PhotoCredit | undefined,
  recipients: TipRecipient[],
): string {
  if (recipients.length > 1) return text.buttonSplit;
  const template = credit ? text.buttonPhoto : text.buttonUploader;
  return fill(template, { name: recipients[0].name });
}

export interface Organizer {
  pubkey?: string;
  profiles: ProfilesByPubkey;
}

/** Says where the sats go, and whether that includes the organizer. */
export function tipDestination(
  text: TipDictionary,
  recipients: TipRecipient[],
  { organizer, locale }: { organizer: Organizer; locale: Locale },
): string {
  const payable = recipients.filter((r) => r.lightningAddress);
  const names = new Intl.ListFormat(locale).format(payable.map((r) => r.name));
  const pubkey = organizer.pubkey?.toLowerCase();
  if (!pubkey) return fill(text.goesTo, { names });

  const address = profileLightningAddress(organizer.profiles[pubkey]);
  const isOrganizer = (r: TipRecipient) =>
    r.pubkey === pubkey || r.lightningAddress === address;
  if (!payable.some(isOrganizer)) {
    return fill(text.goesToNotOrganizer, { names });
  }
  const template = payable.length > 1 ? text.goesTo : text.goesToOrganizer;
  return fill(template, { names });
}

/** Why a payment failed, in the visitor's language; null when it did not. */
export function failureMessage(
  text: TipDictionary,
  { recipient: { name }, invoice, error }: TipPayment,
): string | null {
  if (!error) return null;
  const template = invoice ? text.paymentFailed : text.invoiceFailed;
  return fill(template, { name, detail: error });
}

/** What to show as "where this really goes": the address or the LNURL host. */
export function addressLabel(lightningAddress: string | null): string {
  if (!lightningAddress) return '';
  if (!lightningAddress.toLowerCase().startsWith('lnurl1')) {
    return lightningAddress;
  }
  try {
    return new URL(decodeLnurl(lightningAddress)).host;
  } catch {
    // Not decodable: show its start. Paying it will report the error.
    return `${lightningAddress.slice(0, RAW_LNURL_LENGTH)}…`;
  }
}

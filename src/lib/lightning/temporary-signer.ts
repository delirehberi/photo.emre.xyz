import { finalizeEvent, generateSecretKey } from 'nostr-tools/pure';
import type { NostrSigner } from '../nostr/signer/types';

/**
 * A signer for one payment by someone who is not logged in. The key lives only
 * in this closure: it is never stored or shown.
 */
export function createTemporarySigner(): Pick<
  NostrSigner,
  'type' | 'signEvent'
> {
  const secretKey = generateSecretKey();
  return {
    type: 'privateKey',
    signEvent: async (template) => finalizeEvent(template, secretKey),
  };
}

import {
  parseKeyInput,
  nsecToSecretKey,
  hexToSecretKey,
  secretKeyToHex,
} from '../nostr/keys';
import { PrivateKeySigner } from '../nostr/signer';
import { EncryptedSecretStorage } from './encrypted-storage';

export const privateKeySession = new EncryptedSecretStorage(
  () => (typeof window === 'undefined' ? null : window.sessionStorage),
  'photo_auth_session_sec',
);

export function preparePrivateKey(input: string) {
  const parsed = parseKeyInput(input);
  if (
    parsed.type !== 'nsec' &&
    parsed.type !== 'hex-pub' &&
    parsed.type !== 'hex-sec'
  ) {
    throw new Error(
      'Invalid private key: must be a valid nsec or 64-character hex secret key',
    );
  }
  const secret =
    parsed.type === 'nsec'
      ? nsecToSecretKey(parsed.bech32!)
      : hexToSecretKey(parsed.hex!);
  return {
    signer: new PrivateKeySigner(secret),
    rawHex: secretKeyToHex(secret),
  };
}

export function restorePrivateKeySession(
  login: (secret: string) => Promise<void>,
  onError: (error: unknown) => void,
) {
  let cancelled = false;
  privateKeySession
    .read()
    .then((secret) => {
      if (cancelled) return;
      if (!secret) throw new Error('Saved private-key session is missing');
      return login(secret);
    })
    .catch((error: unknown) => {
      if (!cancelled) onError(error);
    });
  return () => {
    cancelled = true;
  };
}

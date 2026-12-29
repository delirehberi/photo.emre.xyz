import { EncryptedSecretStorage } from './encrypted-storage';

/**
 * Remote signer (bunker) login URI. It can carry the pairing secret, so it is
 * stored encrypted. The legacy plain-text key is migrated on first read.
 */
export const bunkerUriSession = new EncryptedSecretStorage(
  () => (typeof window === 'undefined' ? null : window.localStorage),
  'photo_auth_bunker_uri',
);

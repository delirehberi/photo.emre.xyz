import { describe, it, expect, vi } from 'vitest';
import { renderToString } from 'react-dom/server';
import { DeleteRequestManager } from '../../src/components/policy/DeleteRequestManager';
import { enDictionary } from '../../src/lib/i18n/en';
import type {
  AuthContextValue,
  AuthUser,
} from '../../src/lib/nostr/auth/types';
import type { NostrSigner } from '../../src/lib/nostr/signer/types';

const TEST_HEX =
  '32e1827635450ebb3c5a7d12c1f8e7b2b514439ac10a67eef3d9fd9c5c68e245';

const authMock = vi.hoisted(() => ({ loggedIn: false }));

vi.mock('../../src/lib/nostr/auth/context', async (importOriginal) => {
  const actual =
    await importOriginal<typeof import('../../src/lib/nostr/auth/context')>();
  return {
    ...actual,
    useAuth: (): AuthContextValue => {
      const realAuth = actual.useAuth();
      if (!authMock.loggedIn) return realAuth;
      const user: AuthUser = {
        pubkey: TEST_HEX,
        npub: 'npub1xtscya34g58tk0z605fvr788k263gsu6cy9x0mhnm87echrgufzsevkk5s',
        type: 'nip07',
        isAdmin: false,
      };
      const signer = {} as NostrSigner;
      return { ...realAuth, user, signer };
    },
  };
});

describe('DeleteRequestManager direct DM entry point', () => {
  const render = () =>
    renderToString(
      <DeleteRequestManager initialLocale="en" initialPubkey={TEST_HEX} />,
    );

  it('offers a log-in entry point to a logged-out visitor instead of the DM button', () => {
    authMock.loggedIn = false;
    const html = render();

    expect(html).toContain(enDictionary.deleteRequest.loginToSendDm);
    expect(html).toContain(enDictionary.deleteRequest.logInBtn);
    expect(html).not.toContain(enDictionary.deleteRequest.sendDirectDm);
  });

  it('shows the direct DM button to a logged-in user with a signer', () => {
    authMock.loggedIn = true;
    const html = render();

    expect(html).toContain(enDictionary.deleteRequest.sendDirectDm);
    expect(html).not.toContain(enDictionary.deleteRequest.loginToSendDm);
  });
});

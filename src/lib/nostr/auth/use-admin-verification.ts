import { useEffect, useState } from 'react';
import { z } from 'zod';
import { createAdminChallengeTemplate } from '../admin';
import type { NostrSigner } from '../signer/types';
import type { AuthContextValue } from './types';
import type { NostrEvent } from '../types';

const VERIFY_PATH = '/api/admin/verify';
const VERIFICATION_TIMEOUT_MS = 60_000;
const challengeSchema = z.object({ challenge: z.string().min(1) });
const verificationSchema = z.object({
  success: z.literal(true),
  valid: z.literal(true),
  isAdmin: z.literal(true),
  pubkey: z.string(),
});
type VerificationStatus = 'checking' | 'verified' | 'rejected' | 'error';
interface VerificationResult {
  signer: NostrSigner;
  pubkey: string;
  status: VerificationStatus;
}

async function verifyAdmin(
  signer: NostrSigner,
  pubkey: string,
  signal: AbortSignal,
) {
  const url = new URL(VERIFY_PATH, window.location.origin).href;
  const response = await fetch(url, { signal, cache: 'no-store' });
  if (!response.ok) throw new Error('Admin challenge request failed');
  const { challenge } = challengeSchema.parse(await response.json());
  signal.throwIfAborted();
  let event: NostrEvent;
  try {
    event = await signer.signEvent(
      createAdminChallengeTemplate(challenge, url),
    );
  } catch {
    signal.throwIfAborted();
    // A signer may reject without a standardized error code.
    return 'rejected' as const;
  }
  signal.throwIfAborted();
  const verification = await fetch(url, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ event, challenge }),
    signal,
    cache: 'no-store',
  });
  if (verification.status === 401 || verification.status === 403) {
    return 'rejected' as const;
  }
  if (!verification.ok) throw new Error('Admin verification request failed');
  const result = verificationSchema.safeParse(await verification.json());
  if (
    !result.success ||
    result.data.pubkey !== pubkey ||
    event.pubkey !== pubkey
  ) {
    return 'rejected' as const;
  }
  return 'verified' as const;
}

export function useAdminVerification({
  user,
  signer,
  status,
}: Pick<AuthContextValue, 'user' | 'signer' | 'status'>): VerificationStatus {
  const [result, setResult] = useState<VerificationResult | null>(null);
  const pubkey = user?.pubkey;
  const eligible =
    status === 'authenticated' &&
    !!user?.isAdmin &&
    user.type !== 'readOnly' &&
    !!signer &&
    signer.type !== 'readOnly';

  useEffect(() => {
    setResult(null);
    if (!eligible || !signer || !pubkey) return;
    const controller = new AbortController();
    const timeout = setTimeout(() => {
      controller.abort();
      setResult({ signer, pubkey, status: 'error' });
    }, VERIFICATION_TIMEOUT_MS);
    void verifyAdmin(signer, pubkey, controller.signal).then(
      (verificationStatus) => {
        if (controller.signal.aborted) return;
        setResult({ signer, pubkey, status: verificationStatus });
        clearTimeout(timeout);
      },
      () => {
        if (controller.signal.aborted) return;
        setResult({ signer, pubkey, status: 'error' });
        clearTimeout(timeout);
      },
    );
    return () => {
      controller.abort();
      clearTimeout(timeout);
    };
  }, [eligible, signer, pubkey]);

  if (!eligible) return 'rejected';
  // Never reuse a successful check for a replacement signer or identity.
  if (result?.signer !== signer || result.pubkey !== pubkey) return 'checking';
  return result.status;
}

# Security & Cryptography Audit Report: photo.emre.xyz

> **Audit Date**: 2026-09-06  
> **Revised**: 2026-12-25 (PHO-28), every claim checked against the code and tests named below. Replay protection added in PHO-41.  
> **Scope**: Nostr Protocol Engine, Blossom Media Pipeline, Cloudflare Edge Caching, Authentication Gateways, and SSR Hydration Islands.  
> **Target**: `photo.emre.xyz` (v0.1.0 for the original audit, v1.0.0 for this revision)

Status key used in this report:

- **Verified**: the code does what is described, and a named test covers it.
- **Partial**: the mitigation exists, but a limitation is stated in the same section.
- **Corrected**: the original 2026-09-06 wording did not match the code. The text here replaces it.

---

## 1. Executive Summary

`photo.emre.xyz` has no application database for content. Content lives on Nostr relays and Blossom servers. The only binding in `wrangler.jsonc` is `REPLAY_DB`, a Cloudflare D1 database that holds used event IDs for replay protection (section 3.3). It stores no user content and no secrets. Its two SQL statements use bound parameters, so SQL injection is not part of the attack surface.

The primary security surfaces audited are:

1. Nostr event signature verification (`src/lib/nostr/pool.ts`)
2. Cross-site scripting and content injection (`src/lib/nostr/sanitizer.ts`)
3. Admin challenge-response and replay limits (`src/lib/nostr/admin.ts`)
4. Browser storage of the private key (nsec) and the wallet connection secret (`src/lib/security/`)
5. Edge caching and response headers (`src/middleware.ts`, `src/lib/security/headers.ts`)
6. Blossom NIP-98 authorization (`src/lib/blossom/auth.ts`)

One weakness is open: the Content Security Policy still allows `'unsafe-inline'` styles and `https:` sources. One check is also outstanding: the policy that Astro sends in a production build. Section 5 lists both. The remote signer (bunker) login URI was stored in plain text and is now encrypted (section 3.4.1). Signed admin and cache-purge events can no longer be replayed: used event IDs are stored in D1 (section 3.3).

---

## 2. Threat Vector Analysis & Mitigation Matrix

| Threat Vector | Severity | Vulnerability Description | Mitigation Implemented | Audit Status |
| :--- | :--- | :--- | :--- | :--- |
| **Forged Nostr Events** | Critical | Malicious relays or MITM injectors spoofing Kind 0, 31922, or 1063 events. | Schnorr signature check on a clean copy of each event (`toCleanEvent` and `isVerifiedEvent` in `src/lib/nostr/pool.ts`). Failing events are dropped. Tests: `tests/nostr/pool.test.ts`. | **Verified** (section 3.1) |
| **XSS via User Content** | High | Malicious HTML or JavaScript in album titles, summaries, profile names, or EXIF metadata. | Tag stripping and HTML escaping in `src/lib/nostr/sanitizer.ts`, URL scheme allow-list in `sanitizeUrl`. Two raw-HTML sinks exist: a locally generated QR code, and a JSON-LD data block that `serializeJsonLd` escapes. | **Partial** (section 3.5) |
| **Admin Signature Replay Attack** | High | Re-sending a valid admin authorization event to `/api/admin/verify` or `/api/cache/invalidate`. | Signature, kind, URL, method and challenge checks, plus a timestamp window of 120 seconds (`ADMIN_CHALLENGE_TIMEOUT_SECONDS`). Each accepted event ID is recorded in D1 and a second use is rejected, also when two requests arrive at once. | **Verified** (section 3.3) |
| **Private Key (`nsec`) Exposure** | Critical | Memory leaks, accidental logging, or cleartext retention of keys. | Keys are encrypted at rest in browser storage (section 3.4). The reveal modal masks the key by default. | **Partial** (section 3.4, section 3.4.4) |
| **Clickjacking & MIME Confusion** | Medium | Embedding gallery pages in frames, or MIME sniffing. | `X-Frame-Options: DENY`, `frame-ancestors 'none'` and `X-Content-Type-Options: nosniff` in `SECURITY_HEADERS` (`src/lib/security/headers.ts`), set by `onRequest` in `src/middleware.ts`. | **Verified** (section 4) |
| **Relay Query DoS & Edge Exhaustion** | Medium | Repeated requests overloading upstream relays or Worker execution limits. | Cloudflare edge cache for public SSR routes and read-only endpoints, with `s-maxage=60, stale-while-revalidate=300` (`DEFAULT_CACHE_CONFIG` in `src/lib/cache/edge-cache.ts`). | **Verified** (section 4.1) |
| **Unauthorized Cache Purge** | Medium | Malicious actors purging edge caches to degrade performance. | `/api/cache/invalidate` verifies a signed NIP-98 event, allows admins to purge anything, and allows other users to purge only coordinates under their own pubkey (`src/pages/api/cache/invalidate.ts`). The same event ID can be used once (section 3.3). | **Verified** (section 3.6) |

---

## 3. Detailed Cryptographic & Code Review

### 3.1 Nostr Event Signature Verification

- **Implementation**: `src/lib/nostr/pool.ts`: `toCleanEvent`, `isVerifiedEvent`, `RelayPoolManager.queryEvents`, `RelayPoolManager.queryOne`.
- **Review**: `toCleanEvent` builds a new object containing only `id`, `pubkey`, `created_at`, `kind`, `tags`, `content` and `sig`. That copy is what `verifyEvent` from `nostr-tools/pure` checks. Any verification marker on the incoming object is discarded, so a relay cannot mark a forged event as already verified. `queryEvents` and `queryOne` drop events that fail the check. Verification is on by default (`options.verifySignatures ?? true`), and callers can turn it off explicitly.
- **Other call sites**: the same clean-copy pattern is used in `src/pages/api/cache/invalidate.ts` (`verifyEvent` on `cleanEvent`), `src/lib/nostr/admin.ts` (`verifyAdminChallenge`) and `src/lib/lightning/settlement.ts`. `src/lib/blossom/auth.ts` calls `verifyEvent` on the event parsed from the request header, which has no verification marker to spoof.
- **Tests**:
  - `tests/nostr/pool.test.ts`: "filters out cryptographically forged events when verifySignatures is enabled", "rejects a forged event that carries the verified marker in queryEvents", and "rejects a forged event that carries the verified marker in queryOne".
  - `tests/security/security-audit.test.ts`: "rejects tampered event content on clean event copy" and "rejects tampered signature on clean event copy". These call `verifyEvent` directly on a clean copy, so they show the pattern but do not exercise `pool.ts`.
- **Finding**: **Verified**. Forged signatures and tampered events are rejected.

### 3.2 Dynamic Watermark SVG Injection Defense

- **Status**: removed. The watermark code was never connected to the app and has been deleted. The app generates no SVG from profile data, so this attack surface does not exist.

### 3.3 Admin Challenge-Response Cryptography

- **Implementation**: `src/lib/nostr/admin.ts` (`createAdminChallenge`, `createAdminChallengeTemplate`, `verifyAdminChallenge`), `ADMIN_CHALLENGE_TIMEOUT_SECONDS` in `src/lib/nostr/config.ts`, routes in `src/pages/api/admin/verify.ts`.
- **Review**:
  1. Challenge: 16 random bytes from `crypto.getRandomValues`, prefixed with a timestamp (`createAdminChallenge`).
  2. Verification (`verifyAdminChallenge`): the event must be a kind 27235 NIP-98 event, its signature must verify on a clean copy, its signer must equal `ADMIN_PUBKEY`, its `u` tag must match the verify URL, its `method` tag must be `POST`, its `created_at` must be within 120 seconds of the server clock, and its `challenge` tag must equal the challenge string sent in the request body.
  3. Replay protection (`src/lib/security/replay-store.ts`, PHO-41): after the checks above pass, the route records the event ID with `claimEventId` and rejects the event with `401` if the ID is already stored. The record is one atomic `INSERT ... ON CONFLICT` statement on D1, which has a single primary, so two simultaneous requests with the same event cannot both be claimed, on one instance or on several. The ID is kept until one second after the last moment the event could pass the time check (`created_at` plus 120 seconds). Expired rows are deleted on each claim, and an expired row never blocks a new claim.
  4. **Store unavailable**: if the D1 binding is missing or a query fails, the route returns `503` with `Retry-After: 30` and does not verify or purge. The routes fail closed, because accepting events without the record would reopen replay. The cost is that admin sign-in checks and cache purges wait until D1 is back. Cached pages and browsing are unaffected. The failure is written to the server log.
  5. **Limits**: the server still issues no challenges. `verifyAdminChallenge` accepts any challenge string the client sends, and the replay record is what makes an event single-use. `/api/cache/invalidate` records the ID only after authentication and authorization pass, so an event that gets a `400` or `403` is not consumed.
- **Setup**: create the D1 database and apply `migrations/0001_used_events.sql`, as in `docs/SELF_HOSTING.md` Step 3.3.
- **Tests**: `tests/api/admin-verify.test.ts`: "GET returns a fresh challenge with timestamp and expiration" and "POST returns 401 when signed challenge does not match ADMIN_PUBKEY". `tests/security/security-audit.test.ts`: "rejects challenges with expired timestamps beyond allowable clock drift" and "rejects challenges with mismatched nonce". `tests/api/admin-verify.test.ts` (replay protection): accepts a valid event once and rejects it afterwards, lets exactly one of two simultaneous requests pass, does not record an event that failed verification, and returns `503` when the store fails or the binding is missing. `src/lib/security/replay-store.test.ts`: single claim, ten simultaneous claims yield one winner, rejection on the last accepted second, deletion of expired rows, and `ReplayStoreUnavailableError` on failure. These tests run the real migration and SQL on SQLite. They do not exercise D1 itself, and the single-threaded SQLite driver serializes the simultaneous calls, so atomicity across Cloudflare instances rests on D1's single-writer design.
- **Finding**: **Verified**. The signature, key, URL, method, time and single-use checks hold. The original claim that nonces prevent replay was **Corrected** on 2026-12-25 and is now true through the replay store.

### 3.4 Key and Wallet Secret Storage

This section covers two secrets: the private key (nsec or hex secret) used for an nsec login, and the Nostr Wallet Connect (NWC) connection string, which contains the wallet client secret. Both are encrypted with the same key.

#### 3.4.1 Where each secret is stored

| Secret | Set by | Browser storage | Lifetime |
| :--- | :--- | :--- | :--- |
| nsec login (hex secret) | `loginWithPrivateKey` in `src/lib/nostr/auth/context.tsx` through `privateKeySession.write` | `sessionStorage`, under `photo_auth_session_sec_encrypted` (`src/lib/security/private-key-session.ts`) | Current tab session. Removed on logout and when switching to another login type. |
| NWC connection string | `storeNWC` in `src/lib/lightning/nwc.ts` | `localStorage`, under `photo_emre_xyz_nwc_connection` (`NWC_STORAGE_KEY` in `src/lib/lightning/config.ts`) | Persists until the user disconnects, or logs out (`logout` clears it through `clearStoredNWC`). |
| Bunker URI (NIP-46 login) | `loginWithBunker` and `loginWithNip46Signer` in `src/lib/nostr/auth/context.tsx` | `localStorage`, under `photo_auth_bunker_uri_encrypted` (`src/lib/security/bunker-session.ts`). The login functions write it before the signed-in state is published; if encryption fails, the login fails. | Persists until logout. Removed on logout and when the saved login type is not NIP-46. |

The three encrypted secrets use `EncryptedSecretStorage` (`src/lib/security/encrypted-storage.ts`). On each read, a legacy plaintext value (including an old `photo_auth_bunker_uri`) is re-encrypted and the plaintext copy is removed. If encryption fails, the plaintext is not kept, and the user must sign in again.

#### 3.4.2 Where the encryption key lives

- **Generation**: `getStorageKey` in `src/lib/security/storage-key.ts` creates an AES-GCM 256-bit key with `crypto.subtle.generateKey`, with `extractable = false` and usages `encrypt` and `decrypt`.
- **Storage**: the key is stored as a `CryptoKey` object in IndexedDB, database `photo_secret_storage`, object store `keys`, record `browser-secrets`. Browsers keep it per origin, so it is never sent to the server.
- **First use**: `readOrCreateKey` runs in one `readwrite` transaction. A second tab that initialises at the same moment reuses the committed key and does not overwrite it.
- **Ciphertext format**: `encrypt` in `src/lib/security/encrypted-storage.ts` writes a JSON envelope `{ version, iv, ciphertext }`. The IV is 12 random bytes, generated per save. The additional authenticated data is the storage slot name, so a ciphertext copied into another slot fails to decrypt.
- **Tests**:
  - `src/lib/security/storage-key.test.ts`: "reuses the committed key when two pages initialize concurrently", "reports an IndexedDB open failure", and "reports aborted key transactions and closes the connection".
  - `src/lib/security/encrypted-storage.test.ts`: "encrypts with a non-extractable key and decrypts after a page reload", "uses a fresh IV on every save", "migrates plaintext once and keeps it out of browser storage", "rejects tampered ciphertext and clears the unusable record", "binds ciphertext to its storage slot", "fails closed if the IndexedDB key has been deleted", and "preserves separate session and wallet lifetimes using one key".
  - `src/lib/security/private-key-session.test.tsx`: "persists an encrypted nsec login and removes auth and wallet secrets on logout" and "does not authenticate when encrypted persistence fails".

#### 3.4.3 What the encryption protects against

- Plain-text secrets in `sessionStorage` or `localStorage`. The stored values are an encrypted envelope, and the test "persists an encrypted nsec login" asserts that the hex secret does not appear in the stored value.
- Tampering with or moving a stored value. AES-GCM authentication fails on modified ciphertext, and the slot name binding stops a value being moved between slots.
- Copies of the browser storage data taken without the IndexedDB key. The key is a non-extractable `CryptoKey`, so page script cannot read its raw bytes.

#### 3.4.4 What the encryption does not protect against

- **Script running on the page.** The decryption path runs in the same origin. Any script that runs there, including injected script (XSS), a compromised dependency, or a browser extension with page access, can call `getStorageKey` and `EncryptedSecretStorage.read`, and receive the plaintext secret. The encryption does not add a barrier against that.
- **Someone with access to the browser profile.** The encrypted values and the IndexedDB key sit in the same browser profile. Whoever can read the profile's files can usually read both. The key is not bound to a device, a passphrase or a hardware key.
- **Memory.** Once decrypted, the secret is held in JavaScript memory as a hex string or a `Uint8Array`, and `PrivateKeySigner` keeps the key for the life of the session. JavaScript cannot wipe these values reliably.
- **Wallet secret exposure.** The NWC connection string is persisted in `localStorage`, so it survives browser restarts until logout or disconnect.

The reveal modal is a separate path. `KeypairRevealModal` (`src/components/auth/KeypairRevealModal.tsx`) shows a freshly generated nsec as a row of dots until the user presses the reveal toggle. It keeps the nsec in its props and does not write it to browser storage. The copy buttons call `navigator.clipboard.writeText` and do not clear the clipboard afterwards. The backup button (`handleDownloadBackup`) saves the nsec to an unencrypted JSON file, so the user has to protect that file. Keys come from `generateNostrKeypair` in `src/lib/nostr/keys.ts`, which uses `generateSecretKey` from `nostr-tools/pure`. Tests: `tests/nostr/keys.test.ts` ("generates cryptographically valid keypairs with matching pubkey and npub") and `tests/security/security-audit.test.ts` ("generates cryptographically secure 32-byte keys and valid npub/nsec bech32 formats").

- **Finding**: **Corrected**. The original text said the key was masked in a password field, that clipboard operations clear temporary string handles, and that keys are never stored in the browser. The reveal modal uses a masked `span`, not an `input type="password"`. Nothing is cleared from the clipboard. The nsec login secret is stored in `sessionStorage`, but encrypted.

### 3.5 Input Sanitization

- **Implementation**: `src/lib/nostr/sanitizer.ts`: `escapeHtml`, `sanitizeText`, `sanitizeUrl`, `sanitizeSha256`, `sanitizePubkey`, `sanitizeCoordinate`.
- **Review**:
  - `escapeHtml` replaces `&`, `<`, `>`, `"` and `'`.
  - `sanitizeText` removes anything that looks like a tag with a regular expression, trims the result, and limits its length (2000 characters by default). This is pattern stripping, not an HTML parser. It is not the main defence.
  - `sanitizeUrl` accepts only `http:` and `https:` URLs.
  - The main defence is that user content is rendered as React text, which React escapes. There are two raw-HTML sinks. `dangerouslySetInnerHTML` in `src/components/auth/AuthModal.tsx` renders an SVG from `generateQrSvg` (`src/lib/media/qr.ts`) for the NIP-46 pairing URI, which the app generates itself. `set:html` in `src/layouts/BaseLayout.astro` writes the JSON-LD data block, which can contain user-controlled metadata such as event titles. `serializeJsonLd` (`src/lib/security/headers.ts`) escapes every `<`, so that metadata cannot close the script element.
- **Tests**: `tests/nostr/sanitizer.test.ts`: "escapes dangerous HTML characters", "strips HTML tags and trims whitespace", and "blocks dangerous URL schemes". `tests/security/security-audit.test.ts`: "escapes dangerous HTML characters (<, >, &, \", ') from user content" and "keeps malicious metadata inside its JSON-LD data block" (`serializeJsonLd` in `src/lib/security/headers.ts`).
- **Finding**: **Partial**. The original claim of "comprehensive HTML and attribute sanitization" was **Corrected**. The protection comes from React escaping plus the helpers above, not from attribute-level sanitization.

### 3.6 Cache Purge Authorization

- **Implementation**: `src/pages/api/cache/invalidate.ts`.
- **Review**: the request must carry a NIP-98 event (kind 27235). The event is verified on a clean copy, and its `created_at` must be within `ADMIN_CHALLENGE_TIMEOUT_SECONDS` of the server clock. Admins may purge any coordinate, slug or path. Other signers may purge only a coordinate whose pubkey matches their own, and may not send raw paths or slugs.
- **Replay**: after authorization passes, the event ID is recorded as in section 3.3, and a second use gets `401`. If the store is unavailable the route returns `503` and purges nothing.
- **Tests**: `tests/api/cache-invalidate.test.ts`: "returns 401 when the authorization event is outside the drift window", "returns 403 when non-admin user attempts to invalidate another pubkeys coordinate", "returns 403 when a non-admin purges by slug", "returns 200 and purges only the album and listing entries when the owner invalidates their own coordinate", and the "replay protection" group: second use rejected (body and header), one of two simultaneous requests wins, an unauthorized request does not consume the event, and `503` with nothing purged when the store fails or is not bound.
- **Finding**: **Verified**.

### 3.7 Zap Receipts and Photo Tips

- **Implementation**: `validateZapReceipt` and `waitForZapReceipt` in `src/lib/lightning/settlement.ts`, `createTipInvoice` in `src/lib/lightning/tip-invoice.ts`, `createTemporarySigner` in `src/lib/lightning/temporary-signer.ts`.
- **Receipt checks**: the author must be the `nostrPubkey` of the recipient's Lightning provider, the signature is verified on a clean copy, and the invoice, zap request and amount must match.
- **Tips without login**: each zap is signed with a new temporary key that is kept in memory only. It is never written to browser storage or shown.
- **Untrusted recipients**: tip shares are relay data. A split that cannot be read completely is marked `incomplete`, and `getTipRecipients` in `src/lib/nostr/tip-recipients.ts` returns `null` for it, so it cannot be paid.
- **Limits**: the uploader chooses the recipients and types the name shown for a bare Lightning address. The app does not prove that this person took the photo. WebLN and NWC payments are shown as paid when the wallet reports success, without waiting for a receipt.
- **Tests**: `tests/lightning/settlement.test.ts`: "rejects receipt signed by another key", "rejects receipt without an invoice when one is expected", "rejects receipt when zap request ID does not match" and "rejects receipt when settled amount is below expected sats". `tests/lightning/tip-invoice.test.ts`: "signs each zap without login with its own temporary key" and "rejects an invoice for another amount". `tests/nostr/tip-shares.test.ts`: "caps the recipients at three and reports the rest as lost". These use generated events and mocks, not a live wallet.
- **Finding**: **Partial** (see the limits above).

---

## 4. HTTP Security Headers

### 4.1 Where the headers come from

- `SECURITY_HEADERS` in `src/lib/security/headers.ts` is applied by `onRequest` in `src/middleware.ts`. A header is set only when the response does not already have it, so a route can override one.
- `src/middleware.ts` sets `Cache-Control` on cacheable responses only when the route has not set one, using `DEFAULT_CACHE_CONFIG` from `src/lib/cache/edge-cache.ts`. Admin and `/api/admin` responses get `private, no-cache, no-store, must-revalidate`.
- `isCacheableRoute` in `src/lib/security/headers.ts` excludes `/admin`, `/api/admin`, `/api/cache`, and `/events/create`. Only GET requests are cached. `isCacheableQuery` in `src/lib/cache/photo-variants.ts` also refuses album URLs with any query other than a valid photo link, so invented URLs cannot fill the cache.
- Tests: `tests/security/security-headers.test.ts` covers HSTS, COOP, `X-Frame-Options`, `nosniff`, the referrer policy, and the cacheable routes. `tests/cache/edge-cache.test.ts` covers the cache layer.

### 4.2 Current headers (quoted from `SECURITY_HEADERS`)

```http
Content-Security-Policy: default-src 'self' https:; img-src 'self' data: blob: https:; connect-src 'self' https: wss:; font-src 'self' data: https:; object-src 'none'; base-uri 'self'; form-action 'self'; frame-ancestors 'none'; script-src 'self'; style-src 'self' 'unsafe-inline' https:; style-src-elem 'self' 'unsafe-inline' https:;
X-Content-Type-Options: nosniff
X-Frame-Options: DENY
X-XSS-Protection: 1; mode=block
Referrer-Policy: strict-origin-when-cross-origin
Permissions-Policy: camera=(), microphone=(), geolocation=()
Strict-Transport-Security: max-age=31536000; includeSubDomains; preload
Cross-Origin-Opener-Policy: same-origin-allow-popups
Cache-Control: public, max-age=0, s-maxage=60, stale-while-revalidate=300
```

The `Cache-Control` value is the default for cacheable routes. Admin responses use the `private` value in section 4.1.

### 4.3 Content Security Policy in detail

The policy has two sources.

1. **Fallback policy** (`SECURITY_HEADERS['Content-Security-Policy']`). `script-src` is exactly `'self'`. It has no `'unsafe-inline'`, no `'unsafe-eval'` and no `https:`. The test "allows only self-hosted scripts in the fallback policy" asserts this.
2. **Astro policy** (`experimental.csp` in `astro.config.mjs`, built from `ASTRO_CSP_DIRECTIVES`). It sets `algorithm: 'SHA-256'`, `scriptDirective.resources: ["'self'"]` with `strictDynamic: false`, so Astro adds a hash for each generated inline script, and `styleDirective.resources: ["'self'", "'unsafe-inline'", 'https:']`.

Astro decides which policy reaches the browser for each HTML response. The header below came from `make build` followed by `npx wrangler pages dev ./dist`, requesting `GET /` (2026-12-26). Hashes depend on the page's inline scripts and styles, so other routes may list different hashes. The fallback header in section 4.2 is the policy the middleware sets when Astro does not set one.

```http
content-security-policy: default-src 'self' https:;img-src 'self' data: blob: https:;connect-src 'self' https: wss:;font-src 'self' data: https:;object-src 'none';base-uri 'self';form-action 'self';frame-ancestors 'none'; style-src-elem 'self' 'unsafe-inline' https:; script-src 'self' 'sha256-BF0290pkb3jxQsE7z00xR8Imp8X34FLC88L0lkMnrGw=' 'sha256-QzWFZi+FLIx23tnm9SBU4aEgx4x8DsuASP07mfqol/c=' 'sha256-0chmwFk0zaA528yFfGV7J9ppIpdfTPPULncDF3WG7Zs=' 'sha256-eIXWvAmxkr251LJZkjniEK5LcPF3NkapbJepohwYRIc=' 'sha256-Q2BPg90ZMplYY+FSdApNErhpWafg2hcRRbndmvxuL/Q=' 'sha256-U7a72oKuFFz8D7GUHLA1NZ0ciymHmDOc9T9aVDg2rWU=' 'sha256-p9VbHs/ClkQc+x63XdUjvCAgeWxA4ZGvpebJtMn9jbs='; style-src 'self' 'unsafe-inline' https: 'sha256-vv9IoKo7BSLbWcUHr3tNmfNVmm5L/9Cfn2H6LMk7/ow=' 'sha256-47DEQpj8HBSa+/TImW+5JCeuQeRkm5NMpJWZG3hSuFU=';
```

`STYLE_SRC_ELEM_DIRECTIVE` exists because Radix dialogs insert `<style>` elements at runtime. Astro's style hashes would otherwise make browsers ignore `'unsafe-inline'` for those elements. The test "keeps Radix style elements allowed without weakening script-src" checks that `style-src-elem` allows them without changing `script-src`.

### 4.4 Weak directives that remain

- `'unsafe-inline'` in `style-src` and `style-src-elem`, both in the fallback policy and in the Astro style directive. Inline styles are allowed.
- `https:` as a source in `default-src`, `img-src`, `connect-src`, `font-src`, `style-src` and `style-src-elem`. Any HTTPS origin may be loaded for images, fonts, styles and connections. The relay and Blossom connections need broad `wss:` and `https:` access, so the policy is wide by design.
- `default-src` is not `'none'`. Directives without their own entry, such as `media-src` and `worker-src`, fall back to `'self' https:`.
- `object-src 'none'`, `base-uri 'self'` and `form-action 'self'` are set in both policies. No directive was left out: every form in `src` submits through an `onSubmit` handler with `preventDefault`, and no `<base>`, `<object>` or `<embed>` element is used.
- `script-src` does not include `https:` or `'unsafe-inline'` in either policy, so script injection is limited to the generated hashes and same-origin files.

---

## 5. Open Findings From This Revision

The replay finding from PHO-28 is closed by PHO-41 (section 3.3).

1. **Weak CSP directives** (section 4.4). Fix: remove `'unsafe-inline'` from styles where Radix allows nonces or hashes, replace `https:` with explicit origins for relays, Blossom servers and the image CDN.

---

## 6. Conclusion

The core cryptographic checks hold: relay events are verified on a clean copy, the admin signature and its time window are checked, and the private key and wallet secret are encrypted in browser storage with a non-extractable key. The encryption protects stored values against tampering and against inspection of the storage contents. It does not protect against script that runs on the page, against someone with access to the browser profile, or against memory inspection.

The bunker URI is now encrypted like the other secrets. The open findings in section 5 are real and not yet fixed. This report no longer states that no high or critical issues remain.

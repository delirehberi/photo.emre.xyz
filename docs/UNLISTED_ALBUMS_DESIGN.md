# Design: Unlisted encrypted albums (PHO-32)

> **Status**: Proposed, awaiting approval. No code is part of this task.
> Until a person approves this design, no UI may promise private albums.

## 1. Findings in the current code

- `src/lib/nostr/unlisted.ts` is never imported. It derives a NIP-44 key from
  a private key plus a peer public key. That fits a message between two
  people. It does not fit an album that many guests open, so it is replaced
  (section 3), not wired in.
- Listing is membership based. `collectEventAlbums` (`src/lib/nostr/events-data.ts`)
  reads kind 31924 calendar lists and legacy 31922/31923 events tagged
  `t=event-album`. An album that is in neither is already absent from the home
  page, `/events`, the sitemap and `/stats`.
- `fetchOrgWithEvents` lists every album of an author. It would list an
  encrypted album, so it needs a filter.
- `/album/[...id]` loads the album on the server (`_load-album-page.ts`) and
  caches the page for 60 s at the edge. The middleware keeps a response that
  says `no-store` or `private` out of the cache (`X-Cache: BYPASS`).
- Blossom blobs are public by hash. Photo metadata events are public on relays.

## 2. Decision: three honest levels

| Level | What it is | What it protects |
| :-- | :-- | :-- |
| Public | Today's behaviour. | Nothing. |
| Unlisted | Random 128-bit d-tag, not in any list. Plain content. | Discovery only. Anyone with the link or relay access reads everything. |
| Encrypted | Unlisted plus end-to-end encryption of metadata **and image files**. | Content, from relays, Blossom hosts, this server and its CDN. |

The UI must name the level it gives. "Unlisted" is never described as private.
This design covers building Unlisted and Encrypted. Unlisted is the cheap
subset: it needs only the listing filters of section 5.

## 3. Keys and guest access (question 1)

- One random 256-bit **album key** `K` per encrypted album, made in the
  organizer's browser with `crypto.getRandomValues`.
- Payloads are encrypted with NIP-44 v2 using `K` as the conversation key
  (`nip44.v2.encrypt(plaintext, K)`: random nonce, HKDF, ChaCha20, HMAC).
  A payload over 65 535 bytes is split into several events.
- **Guests get `K` in the URL fragment**:
  `https://photo.emre.xyz/album/<naddr>#k=<base64url K>`.
  A fragment is never sent in a request, so this server, the CDN and relays
  never see it. A QR code and a copy button show the same URL.
- The server cannot decrypt, so it cannot render the album. For an encrypted
  album it sends a generic shell. A client island fetches the events and the
  blobs from relays and Blossom and decrypts in the browser (Web Crypto and
  nostr-tools, both already in the project).
- After load the page moves `K` into `sessionStorage` (keyed by album
  coordinate) and removes the fragment with `history.replaceState`. This keeps
  `K` out of browser history sync and screenshots of the address bar. The
  organizer's **Share** button rebuilds the link. A reload in the same tab still
  works; a new tab needs the link again.
- **The organizer recovers `K`** from a NIP-44 self-encrypted app-data event
  (kind 30078, `d = photo-album-key:<coordinate>`) using the signer's
  `nip44Encrypt`. The NIP-07 and private-key signers expose it already
  (`src/lib/nostr/signer/`); the NIP-46 bunker path must be verified in the
  first task. If a signer lacks NIP-44, encrypted albums are not offered with it.
- Later option (not v1): wrap `K` with a password (scrypt) so link and
  password travel on different channels.
- `unlisted.ts` is rewritten around the symmetric key. `generateUnlistedDTag`
  and `isHighEntropyDTag` stay. `getConversationKey` is removed.

### Event shape

- Album: kind 31922/31923, d-tag random, public tags `encrypted=1`, a fixed
  placeholder date (required by NIP-52), no `t=event-album`, no location or
  title. `content` is the NIP-44 ciphertext of
  `{ title, summary, dates, location, cover, ... }`.
- Photos: kind 20, public tag `a=<album coordinate>` (needed to query).
  `content` is the ciphertext of the imeta list: blob URL, file key,
  nonce, size, dimensions, caption, credit.
- Metadata that stays visible: organizer pubkey, coordinate, number and timing
  of events, blob sizes. This is stated in the UI help text.
- Publishing goes to `PRIMARY_RELAY` and relays named in the naddr hint, not
  to every global relay. This limits how far ciphertext spreads. `resolveAlbumTarget`
  already reads relay hints from the naddr.

## 4. Image files (question 2)

Yes, files are encrypted too. Encrypting only the event leaves every blob
readable by anyone who learns its hash.

- Each photo gets a random 256-bit file key and a 96-bit nonce. The browser
  encrypts the bytes with AES-256-GCM (Web Crypto) after the existing pipeline
  (resize, EXIF removal, watermark in `src/lib/media/`) and before hashing.
- The ciphertext is uploaded as `application/octet-stream`. Its SHA-256 is the
  Blossom hash, so NIP-98 auth and server-side hash checks work unchanged.
  File key and nonce live only inside the encrypted photo event.
- Thumbnails (about 480 and 1600 px wide) are separate encrypted blobs made
  at upload time. Cloudflare image resizing and the variants in
  `src/lib/cache/photo-variants.ts` cannot work on ciphertext, so encrypted
  albums trade CDN resizing for upload-time variants and in-browser decryption
  to blob URLs. Large albums use lazy decryption per visible tile.
- Deleting a photo works as today: kind 5 for the event, Blossom delete for the
  blob. Blossom hosts may keep copies, so deletion is best effort.

## 5. Keeping albums out of lists, search, sitemap and cache (question 3)

Rule: the album never enters a list, and every reader that works from an author
or a tag drops it.

1. **Never listed.** Encrypted albums are not added to a kind 31924 calendar
   list and carry no `t=event-album` tag. `collectEventAlbums` then never sees
   them.
2. **One predicate.** `parseEventAlbum` sets `visibility: 'public' | 'unlisted' | 'encrypted'`
   from the `encrypted` tag or a high-entropy d-tag (`isHighEntropyDTag`).
   `isPubliclyListed(album)` is applied in `collectEventAlbums`,
   `fetchOrgWithEvents`, `sitemap.xml.ts`, `stats.ts`, `api/stats.ts`,
   `EventsGrid` and the org page. A new reader of albums must use it; a test
   per reader proves an encrypted fixture is dropped.
3. **Search engines.** The album page sends `X-Robots-Tag: noindex, nofollow, noarchive`
   and `<meta name="robots">` for unlisted and encrypted albums. `robots.txt`
   is not used: it would publish the path list.
4. **Edge cache.** The server loads the album event first (it already does).
   If it is encrypted or unlisted, it answers `Cache-Control: private, no-store`.
   The middleware already turns that into `X-Cache: BYPASS`; a test locks it
   in for both `/album/` and `/en/album/`. The shell contains no album data, so
   an accidental cache hit would leak nothing.
5. **Previews and tracking.** No Open Graph title, image or JSON-LD for these
   albums. `Referrer-Policy: no-referrer`. No third-party script on the shell,
   and any analytics strips the fragment. The CSP `connect-src` is narrowed to
   the configured relays and Blossom hosts for this page.
6. **Cache purge.** Nothing is cached, so `api/cache/invalidate` needs no change.

## 6. Guest uploads (question 4)

Today an uploader signs with their own Nostr key. A guest has none, and
Blossom and relays need a signature.

- The organizer creates a separate **guest upload key** `G`, a throwaway Nostr
  key pair scoped to one album. It is stored in `K`'s album payload only for
  the contribute link, and self-encrypted for the organizer (kind 30078).
- Two links:
  - **View link**: `#k=<K>`. Read only.
  - **Contribute link**: `#k=<K>&g=<G secret>`. Guests encrypt, upload to
    Blossom with NIP-98 auth signed by `G`, and publish kind 20 events signed
    by `G`. The guest's typed display name is inside the encrypted payload.
- Spam control: the organizer's Blossom server and relay allow-list only the
  pubkey of `G` for writes (configured in the self-hosting guide). Size and
  count limits are enforced by that server, and the client checks them before
  uploading.
- Photos by `G` are "community" photos (`partitionPhotos` already separates
  them from the album author's).
- Moderation: the organizer holds `G`, so the organizer can sign kind 5
  deletions for guest photos.
- Revocation of uploads: the organizer makes a new `G`, removes the old pubkey
  from the allow-list and shares a new contribute link. Existing photos stay.

## 7. A leaked link (question 4)

A leaked `K` decrypts every past and future payload of that album, and the
ciphertext cannot be recalled from relays and Blossom hosts. Anyone who already
downloaded photos keeps them. Designed responses:

1. **Rotate** (v1 of recovery): the organizer starts "Replace link". The browser
   makes a new album (new d-tag, new `K`), re-encrypts every photo with new
   file keys and uploads new blobs, republishes events, then sends kind 5 and
   Blossom deletes for the old album. File keys must change too: the old
   payloads contain the old file keys, so a leaker who kept them could read
   old blobs while they exist.
2. **Revoke uploads** by changing `G` (section 6), without a full rotation.
3. **Expiry**: an optional `expires` date in the encrypted payload. The client
   stops showing the album after it. This is a courtesy, not enforcement, and
   the UI says so.
4. **Delete album**: kind 5 for album and photo events plus Blossom deletes.
5. **No detection.** The fragment never reaches a server, so there are no
   access logs to show a leak. The UI help text says to share the link only
   where it is acceptable that anyone with it can view.

## 8. Threats not covered

- A guest who saves photos or shares the link on purpose.
- Metadata listed in section 3.
- A compromised organizer browser or extension (holds `K`).
- Blossom hosts that retain deleted blobs.
- Traffic analysis of blob sizes and times.

## 9. Proposed tasks after approval

Each becomes a Bitig task (pending approval), in this order. Roles in brackets.

1. Symmetric album key module: replace `unlisted.ts` internals, base64url key
   encoding, file AES-GCM helpers, signer NIP-44 check including NIP-46. Tests
   with fixed vectors. [medior-developer]
2. `visibility` parsing and `isPubliclyListed` applied to every album reader
   (`collectEventAlbums`, `fetchOrgWithEvents`, sitemap, stats, api/stats,
   org page, EventsGrid) with a fixture test per reader. [medior-developer]
3. Unlisted level end to end: create switch, random d-tag, `noindex` and
   `no-store` for the album page in both locales, middleware bypass test.
   [medior-developer]
4. Encrypted album page: shell, fragment to `sessionStorage`, client fetch and
   decrypt of album and photo events, lazy blob decryption, no OG or JSON-LD.
   [medior-developer]
5. Encrypted publish path: encrypt files and variants before hashing, encrypted
   album and photo events, organizer key recovery event, relay targeting.
   [medior-developer]
6. Guest upload: key `G`, contribute link, signing with `G`, Blossom and relay
   allow-list notes in `docs/SELF_HOSTING.md`, organizer deletion of guest
   photos. [medior-developer]
7. Link recovery: Replace link (rotation), delete album, optional expiry, UI
   help text naming what is and is not protected. [medior-developer]
8. Security review of tasks 1 to 7 and an update of `docs/SECURITY_AUDIT.md`.
   [security reviewer]

## 10. Decisions for the approver

1. Ship Unlisted (task 3) first and separately from Encrypted? Recommended: yes.
2. Strip the fragment after load (section 3)? Recommended: yes, with the
   re-share button.
3. Restrict encrypted events to `PRIMARY_RELAY` plus naddr hints (section 3)?
   Recommended: yes.
4. Accept losing CDN image resizing for encrypted albums (section 4)?

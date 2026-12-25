# Engineering Roadmap: photo.emre.xyz

> **photo.emre.xyz** is an open-source, self-hostable, zero-database, Nostr-native photo gallery and event media platform built on Astro SSR, Cloudflare Pages, Blossom media storage, and the Bitcoin Lightning Network.

---

## 1. Architectural Principles & Specifications

```
                          ┌────────────────────────────────────────────────────────┐
                          │                      Client Browser                    │
                          │   (Astro Island Hydration + Radix UI + Tailwind CSS)   │
                          └────────┬──────────────────────┬────────────────┬───────┘
                                   │                      │                │
            1. Query / Sync Events │      2. Direct Blob  │   3. Lightning │ (WebLN / NWC)
            (NIP-01/07/46/52/68)   │         Upload       │      Payment   │ (planned fees)
                                   ▼                      ▼                ▼
┌──────────────────────────────────────┐     ┌────────────────┐    ┌────────────────┐
│           Nostr Relay Mesh           │     │ Blossom Server │    │ Lightning Node │
│ ──────────────────────────────────── │     │  (Serverless)  │    │  / NWC Gateway │
│ Primary: wss://relay.emre.xyz        │     │ Primal default │    └────────────────┘
│ Global:  wss://relay.damus.io        │     └───────┬────────┘
│          wss://relay.primal.net      │             │
│          wss://nos.lol               │             │ Content Stream
└──────────────────┬───────────────────┘             ▼
                   │ Fetch / SWR        ┌────────────────────────────┐
                   ▼                    │ Planned Edge Worker        │
┌──────────────────────────────────────┐│ /api/download/[hash]       │
│        Cloudflare Pages (SSR)        ││ - Dynamic Content-Owner    │
│  - Cloudflare Cache API (SWR)        ││   Watermark Overlay        │
│  - HTML & Metadata Pre-rendering     ││ - Resizing & Streaming     │
└──────────────────────────────────────┘└────────────────────────────┘
```

### 1.1 Zero-Database Architecture (Relay as Single Source of Truth)
- **No SQL, No KV, No D1**: No mutable traditional relational database or centralized state engine.
- **Relay Mesh Topology**:
  - **Primary Relay (`wss://relay.emre.xyz`)**: first entry in the default relay list.
  - **Global Relay Federation (code default)**: `wss://purplepag.es`, `wss://relay.damus.io`, `wss://nos.lol`, `wss://relay.primal.net`, `wss://relay.snort.social`. Queried in parallel with deduplication.
  - **Override**: `PUBLIC_DEFAULT_RELAYS` replaces the whole list. The repository's `wrangler.jsonc` sets its own list.
- **Cache Relay**: `wss://cache.nostr.org.tr` (`DEFAULT_CACHE_RELAY`) is used for read queries by default. `PUBLIC_USE_CACHE_RELAY=false` turns it off; `PUBLIC_CACHE_RELAY_URL` changes the endpoint.
- **Edge Cache**: Cloudflare Cache API + `stale-while-revalidate` (SWR) headers cache public SSR routes and read-only endpoints at edge locations.

### 1.2 Media Infrastructure (Blossom)
- **Default Server**: `https://blossom.primal.net` (`DEFAULT_BLOSSOM_SERVER_URL` in `src/lib/blossom/servers.ts`). Changing the default means editing that constant.
- **Server Choice**: users pick a curated server (`blossom.primal.net`, `media.nostr.org.tr` for community members, `media.emre.xyz` for authorized organisations, `cdn.satellite.earth`, `nostr.download`), add a custom URL, or use the servers in their Kind 10063 list.
- **Content Addressing**: blobs are named by SHA-256 (`https://<server>/<sha256>`). The hash is computed in the browser before upload.
- **Authorization**: uploads and deletes send a Kind 24242 (BUD-11) event. If the server rejects it, the client retries with NIP-98 (Kind 27235).
- **Planned: Dynamic Content-Owner Watermarking**:
  - Download route: `/api/download/:hash?album=:album_id`. Not implemented: no route exists, and the watermark module is not imported by any page.
  - Resolution chain (planned):
    $$\text{Watermark Label} = \text{Publisher NIP-05} \;\lor\; \text{Kind 0 Display Name} \;\lor\; \text{Kind 0 Name} \;\lor\; \text{"@delirehberi"}$$
  - Intended rendering: Cloudflare Worker edge streaming with Canvas/SVG compositing.

### 1.3 Nostr Event Data Specifications

| Entity | Nostr Kind | Identifier / Tagging Schema | Description |
| :--- | :--- | :--- | :--- |
| **Organization Profile** | `0` | Standard profile metadata | `{"name": "...", "display_name": "...", "nip05": "...", "picture": "...", "about": "..."}` |
| **Date-based Album / Event** | `31922` | NIP-52 Date-based Calendar Event | Parameterized replaceable `d` tag. Tags: `["d", "<album-slug>"]`, `["title", "..."]`, `["start", "<timestamp>"]`, `["end", "<timestamp>"]`, `["summary", "..."]`, `["t", "event-album"]` |
| **Time-based Album / Event** | `31923` | NIP-52 Time-based Calendar Event | Same tags as `31922`. Shown in galleries and edited in place (the kind is kept). |
| **Monthly Calendar List** | `31924` | NIP-52 Calendar List (federated curation) | Parameterized replaceable `d` tag (month). Tags: `["a", "31922:<pubkey>:<d_tag>"]` or `["a", "31923:<pubkey>:<d_tag>"]` |
| **Photo Batch** | `20` | NIP-68 Picture Event | One signed event per upload batch. Tags: `["a", "31922:<org_pubkey>:<d_tag>"]`, `["title", "..."]`, `["t", "..."]`, one `imeta` tag per photo |
| **Legacy Photo Item** | `1063` | NIP-94 File Metadata | Read for older photos. New uploads do not publish this kind. Tags: `["url", ...]`, `["x", "<sha256>"]`, `["m", "image/jpeg"]`, `["dim", "<width>x<height>"]`, `["a", "31922:<org_pubkey>:<d_tag>"]` |
| **Blossom Server List** | `10063` | Blossom user server list | `["server", "<url>"]` tags, read to offer a user's own servers |
| **Blossom Authorization** | `24242` | BUD-11 | Signed per upload or delete. Tags: `["t", "upload" \| "delete"]`, `["expiration", "<unix>"]`, `["x", "<sha256>"]` |
| **Prepaid Zap / Credit** | `9735` / `30078` | NIP-57 Zap Receipt / Verifiable App Data | Zap receipts confirm organisation zaps and photo tips paid by QR code. Prepaid credit is planned. |

#### Official Gallery vs. Community Uploads
On `/album/[id]`:
- **Official Gallery**: Photos where `event.pubkey === organization.pubkey`. Displayed in the primary hero masonry grid.
- **Community Uploads**: Photos where `event.pubkey !== organization.pubkey` but tagging the album's `a` tag `["a", "31922:<org_pubkey>:<d_tag>"]`. Displayed in a designated collapsible community tab/section.
- **Unlisted Albums (planned)**: intended to use high-entropy `d` tags or NIP-44 encrypted payloads. The generator exists in `src/lib/nostr/unlisted.ts`, but no screen uses it.

### 1.4 Lightning Network

- **Available**: organisation zaps (NIP-57) on organisation pages through WebLN, NWC (NIP-47), or a LNURL / Lightning address invoice. WebLN and NWC payments show success when the wallet confirms them; QR payments wait for a zap receipt.
- **Available**: photo tips in the photo viewer, without login. Recipients known by public key get a NIP-57 zap; a bare Lightning address gets a plain LNURL payment. A tip is confirmed by the wallet, a zap receipt, or the provider's LUD-21 verify URL. Without any of these, the payer marks it as sent.
- **Planned: Prepaid Model**:
  - **Create Organisation**: `100 sats`
  - **Create Event / Album**: `100 sats`
  - **Image Upload**: `21 sats` per image
  - **Admin Exemption**: `PUBLIC_ADMIN_PUBKEY` (default `DEFAULT_ADMIN_PUBKEY` in `src/lib/nostr/config.ts`) would bypass fees.
  - The rate module (`src/lib/lightning/rates.ts`) exists, but no page uses the payment gate. Creating and uploading are free today.

### 1.5 UI Design System & Component Isolation
- **Styling**: Tailwind CSS with standard responsive layouts and custom CSS columns/subgrid.
- **Primitives**: Radix UI (`@radix-ui/react-dialog`, `@radix-ui/react-dropdown-menu`, `@radix-ui/react-popover`, `@radix-ui/react-tabs`, `@radix-ui/react-tooltip`) for robust, accessible, unstyled interaction foundations.
- **Established UI Patterns**: Standard aspect-ratio masonry grids, standard full-screen lightbox modal with touch swipe and keyboard navigation, standard mobile bottom sheets for upload and bunker connection.
- **Storybook**: Full Storybook environment to isolate, document, and test components across all responsive breakpoints and theme states.

---

## 2. Phased Implementation Roadmap

### Phase Overview & Execution Sequence

| Phase | Milestone Name | Key Focus Areas | Dependencies |
| :--- | :--- | :--- | :--- |
| **Phase 1** | Foundation & Storybook Design System | Astro SSR, Cloudflare Pages adapter, Tailwind CSS, Radix UI primitives, Storybook setup, Makefile | Initial setup |
| **Phase 2** | Nostr Relay Engine & Data Modeling | Relay mesh client, cache relay, event schemas (Kind 0, 20, 31922, 31923, 31924, 1063), official vs. community partition | Phase 1 |
| **Phase 3** | Blossom Media & Edge Watermarking | Blossom client with server choice, Kind 24242 upload auth with NIP-98 fallback, watermarking (planned) | Phase 2 |
| **Phase 4** | Authentication & Admin Keypair Creator | NIP-07 extension & NIP-46 Bunker login, Admin keypair generator (`nsec`/`npub`) with one-time reveal modal | Phase 3 |
| **Phase 5** | Lightning Monetization | WebLN, NWC and LNURL organisation zaps and photo tips (available); prepaid 100/100/21 sat enforcement (planned) | Phase 4 |
| **Phase 6** | Frontend Gallery, Lightbox & Polish | CLS-free dual-section Masonry layout (`dim` aspect ratios), Lightbox with EXIF viewer, Storybook coverage | Phase 5 |
| **Phase 7** | Edge Caching & Open-Source Release | Cloudflare Cache API with SWR headers, self-hosting guide, Wrangler configs, security audit | Phase 6 |
| **Phase 8** | v1.0.0 Product Gaps (PHO-3) | Batch publishing, self-service editing, admin metrics, relay checks, older events, Turkish and English screens | Phase 7 |

### Phase 1: Tooling, Design System & Storybook
- [x] Initialize Astro project with SSR mode (`output: 'server'`) and Cloudflare Pages adapter (`@astrojs/cloudflare`).
- [x] Install and configure `@astrojs/react`, Tailwind CSS, and Radix UI primitives.
- [x] Initialize Storybook (`@storybook/react` with Vite/Tailwind integration).
- [x] Implement `Makefile` with targets: `dev`, `build`, `preview`, `deploy`, `storybook`, `build-storybook`, `lint`, `format`, `check`, and `test`, enforcing `nvm use`.
- [x] Configure strict TypeScript (`tsconfig.json`) and ESLint/Prettier formatting standards.

### Phase 2: Nostr Relay Mesh & Zero-Database Architecture
- [x] Set up `nostr-tools` with connection pooling and multi-relay querying.
- [x] Configure default relay list (code default, overridable with `PUBLIC_DEFAULT_RELAYS`):
  - Primary: `wss://relay.emre.xyz`
  - Global: `wss://purplepag.es`, `wss://relay.damus.io`, `wss://nos.lol`, `wss://relay.primal.net`, `wss://relay.snort.social`
- [x] Route read queries through the cache relay `wss://cache.nostr.org.tr` by default (`PUBLIC_USE_CACHE_RELAY`).
- [x] Implement parallel querying with timeout deduplication (`SimplePool`) and fastest-first response resolution.
- [x] Build type-safe event schemas:
  - Organization Profile (Kind `0`).
  - Event Album (Kind `31922`) and time-based Event Album (Kind `31923`), with replaceable `d` tag support.
  - Monthly Calendar List (Kind `31924`).
  - Photo Batch (Kind `20`, NIP-68) and legacy Photo Metadata (Kind `1063`, read only), parsing `url`, `x` (SHA-256), `dim` (width $\times$ height), `m` (mime), and `a` tag references.
- [x] Implement official vs. community photo separation logic:
  - Filter by `event.pubkey === album.pubkey`.
- [ ] Support unlisted album resolutions (randomized high-entropy `d` tags and NIP-44 client decryption). Planned: the generator exists, but no screen uses it.

### Phase 3: Blossom Media Pipeline & Watermarking
- [x] Configure the Blossom HTTP client with server choice:
  - Default `https://blossom.primal.net`, curated servers, custom URLs, and servers from the user's Kind 10063 list.
  - Client-side SHA-256 checksum calculation (`crypto.subtle.digest`).
  - Kind 24242 (BUD-11) upload and delete authorization, with NIP-98 (Kind `27235`) fallback.
  - Direct HTTP `PUT` blob upload with progress reporting.
- [x] Extract image dimensions (`dim`) client-side prior to upload for inclusion in the event.
- [ ] Planned: Cloudflare Worker edge route `/api/download/:hash`:
  - Resolve content owner pubkey from the corresponding Kind 20 / 31922 event.
  - Fetch Kind 0 metadata for the owner from `wss://relay.emre.xyz` or global relays.
  - Determine watermark string: `nip05 || display_name || name || "@delirehberi"`.
  - Stream image with dynamic SVG/Canvas watermark stamped onto bottom-right corner using Cloudflare Image Transformers.
  - Set aggressive edge cache headers (`Cache-Control: public, max-age=31536000, immutable`).
  - Status: not implemented. The watermark module (`src/lib/media/watermark.ts`) is not imported by any page.

### Phase 4: Authentication, Admin Panel & Account Creator
- [x] Implement cryptographic login options:
  - NIP-07 extension support (`window.nostr`).
  - NIP-46 Nostr Connect / Bunker support with pairing QR code drawer.
- [x] Implement Admin Gatekeeper:
  - Validate caller against `ADMIN_PUBKEY` via challenge-response signature.
- [x] Build Organization Creator in Admin Panel:
  - Option 1: In-browser keypair generation via `generateSecretKey()` / `getPublicKey()`.
  - Radix UI Modal with secure one-time `nsec` reveal, clipboard copy, and download backup.
  - Option 2: Associate existing `npub`.
  - Broadcast initial Kind 0 metadata event to `wss://relay.emre.xyz` and global relays.

### Phase 5: Lightning Network Monetization
- [x] Organisation zaps (NIP-57) through WebLN (`window.webln.sendPayment(invoice)`), NWC (NIP-47) with stored connection strings, and LNURL / Lightning address invoices.
- [x] Zap receipts: organisation zaps paid by QR code wait for a NIP-57 zap receipt before success is shown. If the provider does not support zaps, the payer gets a plain invoice with no confirmation.
- [x] Photo tips (PHO-33): photographer credit and tip shares in both upload forms (up to 3 recipients), recipients shown in the viewer, payment without login, and photo links with their own preview.
- [ ] Planned: prepaid rate enforcement module:
  - Organisation Creation: `100 sats`
  - Event / Album Creation: `100 sats`
  - Image Upload: `21 sats` per image
  - Admin bypass: the admin pubkey pays `0 sats`.
  - Status: `src/lib/lightning/rates.ts` exists, but no page uses the payment gate.
- [ ] Planned: prepaid credit verification for platform actions (signed L402 tokens or Zap Receipts).

### Phase 6: Frontend Experience, Lightbox & Storybook Polish
- [x] Construct CLS-free dual-section Masonry Layout:
  - Calculate aspect ratios dynamically from `dim` tag (`aspect-ratio: width / height`) to eliminate layout shift during image loading.
  - Section 1: Official Gallery (`pubkey === org.pubkey`).
  - Section 2: Community Uploads (`pubkey !== org.pubkey`).
- [x] Build accessible Lightbox component:
  - Full-screen view using Radix Dialog.
  - EXIF viewer (shutter speed, ISO, aperture, camera model).
  - Deep-linkable URLs (`/album/:id?photo=:hash`).
  - Download button for the original file. The watermarked download is planned (Phase 3).
- [x] Build mobile upload drawer (Radix Sheet/Dialog) with multi-file queue and progress tracking.
- [x] Create Storybook stories for every component state:
  - `PhotoCard` (default, loading, error, community badge).
  - `MasonryGrid` (responsive columns: 1, 2, 3, 4).
  - `Lightbox` (single view, multi-view with arrow keys, EXIF open/closed).
  - `KeypairRevealModal` (masked, revealed, copied).
  - `LightningPaymentModal` (idle, invoice generated, paid).

### Phase 7: Edge Caching, Open Source Packaging & Self-Hosting
- [x] Implement Cloudflare Cache API middleware in Astro SSR:
  - Cache public SSR pages and read-only endpoints with SWR headers (`s-maxage=60, stale-while-revalidate=300`) on routes listed in `isCacheableRoute` (`src/lib/security/headers.ts`).
  - Instant edge invalidation after albums and photos are published (`/api/cache/invalidate`).
- [x] Document complete self-hosting setup:
  - Deploying `blossom-serverless` to Cloudflare Workers with R2 storage.
  - Deploying `photo.emre.xyz` to Cloudflare Pages via `wrangler.jsonc`.
  - Custom domain configuration, SSL/TLS, and relay mesh tuning.
- [x] Perform security and cryptography audit (XSS sanitization, event signature verification, secret key memory hygiene). See `docs/SECURITY_AUDIT.md`.

### Phase 8: v1.0.0 Product Gaps (PHO-3)
- [x] Batch publishing: one upload batch is published as one Kind 20 event, signed once.
- [x] Uploaders can delete their own photos (Kind 5 deletion request). A Kind 20 batch keeps its remaining photos.
- [x] Album owners can edit title, description, dates, location and cover. Edits keep the album's kind and identifier.
- [x] Older events are loaded on demand (`/events/older`).
- [x] Admin dashboard shows live metrics and relay/media checks. Public telemetry is at `/stats`.
- [x] Turkish and English screens (`src/lib/i18n/tr.ts`, `src/lib/i18n/en.ts`, `/en/*` routes).
- [ ] Translate the remaining form validation messages, which are Turkish only (PHO-39).

---

## 3. Technology Stack Reference

| Layer | Technology | Rationale |
| :--- | :--- | :--- |
| **Framework** | Astro 5+ (SSR mode) | Lightning-fast static + server-rendered hybrid, zero-JS by default |
| **Edge Runtime** | Cloudflare Pages + Workers | Global edge execution, sub-50ms latency worldwide |
| **Component Model**| React 19 + Radix UI | Standard, unstyled, accessible interactive components |
| **Styling** | Tailwind CSS | Utility-first, predictable styling with no CSS bloat |
| **Component Docs** | Storybook 8+ | Isolated component development and state testing |
| **Nostr Engine** | `nostr-tools` | TypeScript Nostr library |
| **Media Backend** | Blossom (default `blossom.primal.net`, self-hostable) | Decentralized, content-addressed, Kind 24242 authenticated storage |
| **Monetization** | WebLN + NWC (NIP-47) + LNURL | Organisation zaps and photo tips today; prepaid fees planned |

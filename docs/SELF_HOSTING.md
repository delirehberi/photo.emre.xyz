# Self-Hosting Guide: photo.emre.xyz

> **photo.emre.xyz** is an open-source, sovereign, zero-database photo gallery and event media platform built on Astro SSR, Cloudflare Pages, Blossom media storage, and the Nostr protocol.

This guide provides an end-to-end walkthrough for deploying your own instance of `photo.emre.xyz` on Cloudflare's global edge infrastructure. It can also use your own Blossom media server.

---

## Architectural Overview

```
                      ┌─────────────────────────────────┐
                      │          Custom Domain          │
                      │       (e.g., photo.your.xyz)    │
                      └────────────────┬────────────────┘
                                       │
                                       ▼
                      ┌─────────────────────────────────┐
                      │     Cloudflare Pages (SSR)      │
                      │  - Astro 5 SSR Runtime          │
                      │  - Cloudflare Cache API (SWR)   │
                      └────────┬───────────────┬────────┘
                               │               │
       Nostr Queries & Events  │               │ Media Blobs (PUT/GET)
       (NIP-01/20/52/57)       ▼               ▼ (Kind 24242, NIP-98 fallback)
       ┌────────────────────────────┐    ┌────────────────────────────┐
       │      Nostr Relay Mesh      │    │ Blossom Server             │
       │ ────────────────────────── │    │ (default blossom.primal.net│
       │ Primary: relay.your.xyz    │    │  or your own, e.g.         │
       │ Global:  relay.damus.io    │    │  media.your.xyz on R2)     │
       │          relay.primal.net  │    └────────────────────────────┘
       │          nos.lol           │
       └────────────────────────────┘
```

---

## 1. Prerequisites

Before starting, ensure you have:

1. **Cloudflare Account**: Free or Paid plan with access to Pages, Workers, and R2.
2. **Domain Name**: Delegated to Cloudflare DNS (for automatic SSL and edge routing).
3. **Nostr Keypair**: An administrator Nostr private/public key (`npub` and `nsec`).
4. **Local Development Tools**:
   - Node.js 22+ (recommended via `nvm`)
   - `wrangler` CLI (`npm install -g wrangler` or via `npx wrangler`)
   - `make` and `git`

---

## 2. Blossom Media Storage (Optional Own Server)

`photo.emre.xyz` stores media as content-addressed SHA-256 blobs on a Blossom server. By default it uses the public `https://blossom.primal.net`, so you can skip this section. Run your own server if you want the media to stay under your control. We recommend [`Nostr-org-tr/blossom-serverless`](https://github.com/Nostr-org-tr/blossom-serverless), which runs as a Cloudflare Worker backed by an R2 bucket.

### Step 2.1: Clone and Configure Blossom Serverless

```bash
git clone https://github.com/Nostr-org-tr/blossom-serverless.git
cd blossom-serverless
npm install
```

### Step 2.2: Create an R2 Storage Bucket

```bash
# Create R2 bucket for raw media blobs
npx wrangler r2 bucket create blossom-media
```

### Step 2.3: Configure `wrangler.toml`

Edit `wrangler.toml` in `blossom-serverless`:

```toml
name = "blossom-serverless"
main = "src/index.ts"
compatibility_date = "2024-09-23"

# Bind Cloudflare R2 bucket
[[r2_buckets]]
binding = "BUCKET"
bucket_name = "blossom-media"

[vars]
# Restrict uploads to your admin pubkey, or leave open for multi-tenant
AUTHORIZED_PUBKEYS = "your_hex_admin_pubkey_here"
PUBLIC_URL = "https://media.yourdomain.xyz"
```

### Step 2.4: Deploy Blossom Worker & Attach Custom Domain

```bash
npx wrangler deploy
```

In the Cloudflare Dashboard:
1. Navigate to **Workers & Pages** -> **blossom-serverless** -> **Settings** -> **Domains & Routes**.
2. Click **Add Custom Domain** and set `media.yourdomain.xyz`.
3. Cloudflare will automatically provision SSL certificates.

### Step 2.5: Point photo.emre.xyz at Your Blossom Server

The app does not read a Blossom URL from an environment variable. The default server is a constant:

- `DEFAULT_BLOSSOM_SERVER_URL` in `src/lib/blossom/servers.ts` (default `https://blossom.primal.net`). Change it to `https://media.yourdomain.xyz` to make your server the default.
- Optionally add your server to `CURATED_BLOSSOM_SERVERS` in the same file so users can pick it.

Users can also enter a custom Blossom URL in the upload screen. Uploads send a Kind 24242 (BUD-11) authorization and fall back to NIP-98 if the server rejects it.

---

## 3. Configuring and Deploying photo.emre.xyz

### Step 3.1: Clone the Repository

```bash
git clone https://github.com/delirehberi/photo.emre.xyz.git
cd photo.emre.xyz
```

### Step 3.2: Environment Configuration

Install dependencies and verify the Node version:

```bash
# Verify Node version using nvm
nvm use

# Install dependencies
npm install
```

Copy `.env.example` to `.env`, then set the variables below. The browser bundle reads these values at build time (`import.meta.env`), so set them before `make build`.

```bash
# Hex format public key of the instance administrator
PUBLIC_ADMIN_PUBKEY=your_hex_admin_pubkey_here

# Comma-separated Nostr relay mesh. Replaces the whole default list.
PUBLIC_DEFAULT_RELAYS=wss://relay.yourdomain.xyz,wss://relay.damus.io,wss://relay.primal.net,wss://nos.lol
```

| Variable | Read in | Default in code | Effect |
| :--- | :--- | :--- | :--- |
| `PUBLIC_ADMIN_PUBKEY` | `src/lib/nostr/config.ts` | `DEFAULT_ADMIN_PUBKEY` (the project author's key) | Grants `/admin` access and admin cache purges. **Set your own key.** |
| `PUBLIC_DEFAULT_RELAYS` | `src/lib/nostr/config.ts` | `wss://relay.emre.xyz`, `wss://purplepag.es`, `wss://relay.damus.io`, `wss://nos.lol`, `wss://relay.primal.net`, `wss://relay.snort.social` | Relay list for reads and publishing. Only `ws://` and `wss://` entries are kept. |
| `PUBLIC_PLATFORM_LUD16` | `src/lib/lightning/config.ts` | `delirehberi@emre.xyz` | Platform Lightning address, the default recipient in `src/lib/lightning/lnurl.ts`. Set your own before you enable paid features. |
| `PUBLIC_TEST_MODE` | `src/lib/lightning/config.ts` | `true` (any value other than `false`) | While not `false`, platform fees are 0 sats. Has no effect on pages today, because the payment gate is not connected. |

Two values in older examples have no effect and can be removed: `BLOSSOM_SERVER_URL` (see Step 2.5) and `PUBLIC_SITE_URL`. The site URL is the `site` option in `astro.config.mjs`.

**Replace the same values under `vars` in `wrangler.jsonc`.** The repository's file contains the project author's admin key and relay list. Server code uses `process.env` before the build-time value, and with a `compatibility_date` of `2025-04-01` or later Cloudflare fills `process.env` from `vars`. If you leave the author's `PUBLIC_ADMIN_PUBKEY` there, the author's key can pass the server's admin checks on your instance.

`wrangler.jsonc` also sets the Pages project `name`. If you change it, change `--project-name` in the `deploy` target of the `Makefile` too.

### Step 3.3: Create the Replay Store (D1)

`/api/admin/verify` and `/api/cache/invalidate` record each signed event ID they accept in a small Cloudflare D1 database, and refuse the same event a second time. The table holds only the event ID and the time it stops being useful, and rows older than that are deleted on the next request. Without this database both endpoints answer `503` and never verify or purge anything (they fail closed).

```bash
# Create the database, then copy the printed database_id into wrangler.jsonc
npx wrangler d1 create photo-replay

# Create the used_events table (from migrations/0001_used_events.sql)
npx wrangler d1 migrations apply photo-replay --remote
```

In `wrangler.jsonc`, replace `REPLACE_WITH_D1_DATABASE_ID` under `d1_databases` with that ID. Keep the binding name `REPLAY_DB`. For local development, run `npx wrangler d1 migrations apply photo-replay --local` and start the app through `make preview`, which serves the build with the local database. `make dev` has no D1 binding, so the two endpoints answer `503` there.

If the database is down or the binding is missing, both endpoints return `503` with `Retry-After: 30`. Admin sign-in checks and cache purges then wait until D1 is back. Cached pages and normal browsing are not affected.

### Step 3.4: Build the Application

Build the Astro SSR production bundle:

```bash
make build
```

This compiles client-side hydration islands and generates the Cloudflare Pages serverless worker at `./dist/_worker.js`.

### Step 3.5: Deploy to Cloudflare Pages

Deploy using `make deploy` or `wrangler`:

```bash
make deploy
# Or directly:
# npx wrangler pages deploy ./dist --project-name=photo-emre-xyz
```

### Step 3.6: Configure Custom Domain for the Gallery

1. In the Cloudflare Dashboard, go to **Workers & Pages** -> **photo-emre-xyz** -> **Custom domains**.
2. Click **Set up a custom domain** (e.g. `photo.yourdomain.xyz`).
3. Cloudflare configures the DNS CNAME record and provisions SSL automatically.
4. Set `site` in `astro.config.mjs` to the same domain. It is the site URL the app is built for.

---

## 4. Nostr Relay Mesh Architecture & Tuning

`photo.emre.xyz` uses a **zero-database architecture**: Nostr relays are the single source of truth.

### Topology:
1. **Primary Anchor Relay (`wss://relay.yourdomain.xyz`)**:
   - High-throughput, low-latency relay for your organization.
   - Recommended software: `strfry` or `nostr-rs-relay`.
2. **Federated Global Relays (`wss://relay.damus.io`, `wss://relay.primal.net`, `wss://nos.lol`)**:
   - Provide redundancy and censorship-resistant discoverability worldwide.

### Event Kinds Checklist:
- **Kind 0**: Organization profile & NIP-05 verification.
- **Kind 20**: NIP-68 photo batches. One event per upload, with `imeta` tags per photo.
- **Kind 31922**: NIP-52 date-based calendar event albums (with parameterized `d` tags).
- **Kind 31923**: NIP-52 time-based calendar event albums. Shown and edited in place.
- **Kind 31924**: NIP-52 monthly calendar lists (federated curation).
- **Kind 1063**: NIP-94 file metadata. Read for older photos; new uploads use Kind 20.
- **Kind 10063**: Blossom server list. Used to offer a user's own servers.
- **Kind 24242**: Blossom upload and delete authorization (BUD-11).
- **Kind 27235**: NIP-98 HTTP authorization for admin actions, cache purges, and the Blossom fallback.
- **Kind 9735**: NIP-57 zap receipts for organisation zaps and photo tips.

---

## 5. Edge Caching & Invalidation Architecture

### Edge Cache Policy:
- Public SSR pages and read-only endpoints listed in `isCacheableRoute` (`src/lib/security/headers.ts`) are cached via Cloudflare Cache API (`caches.default`) with SWR headers:
  ```http
  Cache-Control: public, max-age=0, s-maxage=60, stale-while-revalidate=300
  X-Cache: HIT | MISS
  ```
- Admin pages and endpoints (`/admin/*`, `/api/admin/*`) are never cached and send `Cache-Control: private, no-cache, no-store, must-revalidate`. `/api/cache/*` and `/events/create` are also left out of the edge cache.

### Instant Edge Invalidation:
When new photos or albums are published, the client issues a `POST` to `/api/cache/invalidate`:
```bash
curl -X POST https://photo.yourdomain.xyz/api/cache/invalidate \
  -H "Content-Type: application/json" \
  -H "Authorization: Nostr <base64-signed-event>" \
  -d '{"coordinate": "31922:<pubkey>:<album-slug>"}'
```
This purges the album's pages and the listing pages derived from it. Non-admin signers may purge only coordinates under their own pubkey.

---

## 6. Verification Checklist

After deployment, verify that all systems operate correctly:

- [ ] **Homepage Loads**: Visit `https://photo.yourdomain.xyz` (HTTP 200).
- [ ] **Security Headers**: Inspect response headers for CSP, HSTS, `X-Content-Type-Options: nosniff`.
- [ ] **Edge Caching**: Reload `/events` and confirm `X-Cache: HIT` on the second request.
- [ ] **Nostr Login**: Authenticate with NIP-07 extension or NIP-46 Bunker.
- [ ] **Replay Store**: Sign in at `/admin`, then send the same signed event to `/api/admin/verify` twice. The second request must return `401`.
- [ ] **Admin Gate**: Sign into `/admin` with `PUBLIC_ADMIN_PUBKEY` and verify keypair creation.
- [ ] **Blossom Upload**: Upload a test photo to your chosen Blossom server; confirm the SHA-256 hash and the Kind 20 broadcast.

---

## 7. Not Yet Available

These features are planned and are not part of a deployment yet:

- **Prepaid Lightning fees** (100 / 100 / 21 sats with an admin exemption): the rate module exists, but no page uses it.
- **Unlisted encrypted albums**: the generator exists, but no screen uses it.

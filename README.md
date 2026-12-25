# photo.emre.xyz

> **A sovereign, decentralized event photo album platform built on the Nostr protocol, Blossom media servers, and Bitcoin Lightning Network.**

---

## 📸 Overview

`photo.emre.xyz` is an open-source organisation album application designed for meetups, hackathons, conferences, and sovereign communities. Organizations can establish their cryptographic identity, publish time-based event albums, upload high-resolution media, and allow attendees to crowdsource event photos directly to the gallery with cryptographic provenance.

```
+-----------------------------------------------------------------------------------------+
|                                    photo.emre.xyz                                       |
|                                                                                         |
|   +-----------------------+     +------------------------+     +--------------------+   |
|   |  Nostr Relays (Mesh)  |     |  Blossom Media Servers |     | Lightning Network  |   |
|   |  - Kind 0 (Org Meta)  |     |  - blossom.primal.net  |     |  - WebLN & NWC     |   |
|   |  - Kind 20 (Pictures) |     |  - Kind 24242 (BUD-11) |     |  - Zaps, photo tips|   |
|   |  - Kind 31922/31923   |     |  - SHA-256 Blobs       |     |  - Paywall: planned|   |
|   |  - Kind 31924 (Lists) |     |  - Kind 10063 (Servers)|     |                    |   |
|   +-----------------------+     +------------------------+     +--------------------+   |
|              ▲                              ▲                             ▲             |
|              │                              │                             │             |
|   +---------------------------------------------------------------------------------+   |
|   |                     Astro SSR + Cloudflare Pages Edge Runtime                   |   |
|   |                     - Zero database (No SQL, No KV, No D1)                      |   |
|   |                     - Zero-CLS Dynamic Aspect Ratio Masonry                     |   |
|   |                     - Stale-While-Revalidate Edge Caching                       |   |
|   +---------------------------------------------------------------------------------+   |
+-----------------------------------------------------------------------------------------+
```

---

## 🏛️ Architectural Pillars

### 1. Zero-Database Invariant
There is **no SQL database, no KV store, and no D1 database**. The Nostr relay network serves as the single source of truth for all metadata, profiles, event calendars, and photo references.

### 2. Blossom Media Storage
Binary assets (high-resolution JPEG, PNG, WEBP) are stored on content-addressed Blossom servers.
- The default server is `https://blossom.primal.net` (`DEFAULT_BLOSSOM_SERVER_URL` in `src/lib/blossom/servers.ts`).
- Users can pick a curated server (`blossom.primal.net`, `media.nostr.org.tr`, `media.emre.xyz`, `cdn.satellite.earth`, `nostr.download`), add a custom URL, or use the servers listed in their Kind 10063 server list.
- Each blob is named by its **SHA-256 hash**.
- Uploads are authorized with **Kind 24242 (BUD-11)** events. If the server rejects that, the client retries with **NIP-98** (Kind 27235).
- EXIF metadata (shutter, aperture, camera model, ISO) is preserved.

### 3. Relay Topology
- **Primary Anchor Relay (`wss://relay.emre.xyz`)**: first entry in the default relay list.
- **Federated Relay Pool (code default)**: `wss://purplepag.es`, `wss://relay.damus.io`, `wss://nos.lol`, `wss://relay.primal.net`, `wss://relay.snort.social`. Organisations broadcast their Kind 0 profiles and Kind 31922 / 31923 event albums to these relays.
- **Cache Relay (`wss://cache.nostr.org.tr`)**: read queries go through this relay by default. Set `PUBLIC_USE_CACHE_RELAY=false` to turn it off.
- `PUBLIC_DEFAULT_RELAYS` replaces the whole default list. The deployed `wrangler.jsonc` sets its own shorter list.
- The platform queries relays simultaneously using timeout racing.

### 4. Zero-CLS Dynamic Masonry
Every photo event stores image dimensions in its NIP-94 `dim` tag (e.g. `1600x1067`). The frontend calculates exact CSS aspect ratios before images load, completely eliminating Cumulative Layout Shift (CLS).

### 5. Bitcoin Lightning
- **Available**: zaps to organisations (NIP-57) on organisation pages, and tips for a single photo in the photo viewer. Both can be paid with WebLN, NWC, or a QR invoice.
- **Planned**: prepaid fees and an admin exemption. See [Planned (Not Available Yet)](#️-planned-not-available-yet).

---

## ✅ Available Now

- **Organisations and albums**: Kind 0 profiles, time-based (Kind 31923) and date-based (Kind 31922) NIP-52 event albums.
- **Batch publishing**: one upload batch becomes one NIP-68 Kind 20 picture event, signed once.
- **Blossom uploads**: Kind 24242 (BUD-11) authorization with a NIP-98 fallback.
- **Choice of Blossom server**: `blossom.primal.net` by default, curated servers, custom URLs, and servers from a user's Kind 10063 list.
- **Monthly calendar lists**: Kind 31924 NIP-52 lists for the events page.
- **Cache relay**: reads go through `wss://cache.nostr.org.tr` by default.
- **Photo and album management**: uploaders can delete their own photos. Album owners can edit details and pick a cover photo. Editing keeps the album's kind and identifier.
- **Older events on demand**: `/events/older` returns earlier calendar windows, which the events page requests when asked.
- **Admin and public metrics**: the admin dashboard shows live metrics and relay/media checks. `/stats` returns public telemetry as JSON.
- **Languages**: Turkish (default) and English screens. Some form validation messages are still Turkish only (PHO-39).
- **Organisation zaps**: NIP-57 zaps through WebLN, NWC, or LNURL when an organisation has a Lightning address.
- **Photo tips**: visitors can tip from the photo viewer without logging in. The viewer shows who receives the sats. A split tip is one payment per recipient.
- **Photo credit and tip shares**: the upload forms ask who took the photos and can share tips between up to 3 recipients. See [`docs/PHOTO_CREDIT_TAGS.md`](./docs/PHOTO_CREDIT_TAGS.md).
- **Photo links**: each photo has a share button. Its link opens that photo and has its own link preview.

---

## 🗺️ Planned (Not Available Yet)

- **Watermarked downloads** (`/api/download/:hash`): no route exists. The watermark module is not imported by any page, and the download button serves the original file.
- **Prepaid Lightning fees** (100 sats per organisation, 100 per album, 21 per photo, with an admin exemption): the rate module exists, but no page uses the payment gate. Creating and uploading are free today.
- **Unlisted encrypted albums**: the unlisted ID generator is not used by any screen.

---

## 📜 Nostr Event Schemas

| Event Kind | Protocol Standard | Description | Key Tags |
| :--- | :--- | :--- | :--- |
| **Kind 0** | NIP-01 | Organization / User Metadata | `name`, `display_name`, `about`, `picture`, `nip05`, `lud16` |
| **Kind 20** | NIP-68 | Photo batch (one event per upload) | `a` (album coordinate), `title`, `t`, `imeta`, `credit`, `zap`, `lnsplit` |
| **Kind 31922** | NIP-52 | Date-based Calendar Event Album | `d` (slug), `title`, `summary`, `start`, `end`, `location`, `t: event-album` |
| **Kind 31923** | NIP-52 | Time-based Calendar Event Album (shown and edited in place) | Same as Kind 31922 |
| **Kind 31924** | NIP-52 | Monthly calendar list (federated curation) | `d`, `title`, `description`, `a` |
| **Kind 1063** | NIP-94 | Legacy photo metadata (read only; new uploads use Kind 20) | `url`, `x` (sha256), `m` (mime), `dim`, `a`, `exif` |
| **Kind 10063** | Blossom | User's Blossom server list | `server` |
| **Kind 24242** | BUD-11 | Blossom upload and delete authorization | `t` (verb), `expiration`, `x` (sha256) |
| **Kind 27235** | NIP-98 | HTTP Request Authorization (admin, cache purge, Blossom fallback) | `u` (URL), `method`, `payload` |

---

## 🚀 Quick Start & Development

### Prerequisites
- Node.js v22 (managed via `.nvmrc`)
- npm

### Commands via Makefile

Always use the included `Makefile` to run tasks:

```bash
# Start local development server
make dev

# Run unit and integration test suite
make test

# Run Astro TypeScript diagnostics
make check

# Lint and check formatting
make lint

# Automatically format code
make format

# Build for Cloudflare Pages
make build

# Preview production build locally with Wrangler
make preview

# Deploy to Cloudflare Pages
make deploy
```

---

## 🛡️ Security & Privacy

- **Client-Side Cryptography**: Secret keys (`nsec`) are never sent over the wire or stored on backend servers.
- **NIP-07 / Bunker Support**: Browser extensions (Alby, nos2x) and remote signers (Nostr Bunker) handle all event signing securely.
- **Signature Checks**: Relay events are verified on a clean copy before use. Events that fail the check are dropped.
- **XSS Sanitization**: Relay content (titles, profile names, EXIF tags) has tags stripped and HTML escaped before rendering. Link URLs must pass a scheme allow-list.
- **Content Addressing**: Blobs are named by the SHA-256 hash computed in the browser before upload. The app does not re-check downloaded bytes against that hash.
- **Admin Authorization**: Admin actions use a signed NIP-98 event with a 120-second window. The server stores no used nonces, so a captured event can be replayed inside that window.

---

## 📄 License

Released under the MIT + NO CLAUDE License (MITNC-1.0). See [`LICENSE`](./LICENSE). Open source and self-hostable.

# Photo credit and tip share tags

Photo events (Kind 20 and Kind 1063) record who took the photos and who receives
their tips. The tags belong to the event, so every photo in a Kind 20 batch has
the same credit. Code: `src/lib/nostr/tip-shares.ts`.

## Tags

| Tag | Meaning |
| --- | --- |
| `["credit", "uploader"]` | Custom. The uploader answered "I did". |
| `["credit", "other"]` | Custom. Someone else took the photos. The first recipient tag is the photographer. |
| `["zap", <pubkey hex>, <relay>, <weight>]` | NIP-57 split recipient known by Nostr public key. |
| `["lnsplit", <lightning address>, <weight>, <name>]` | Custom. Recipient known only by Lightning address. `name` is typed by the uploader. |

A Lightning address is never written into a `zap` tag. It is public once
published and cannot be edited; an npub recipient can change the address in
their profile.

Example, 70% to a photographer with a Lightning address and 30% to an npub:

```json
[
  ["credit", "other"],
  ["lnsplit", "ada@example.com", "70", "Ada"],
  ["zap", "32e1…e245", "wss://purplepag.es", "30"]
]
```

## Writing

- At most 3 recipients, with whole percentages that add up to 100.
- The upload forms check that each recipient can be paid (an npub's profile has
  a Lightning address, and the LNURL endpoint answers) before uploading.

## Reading

Relay data is untrusted. An unusable tag is ignored and the photo still loads,
but the split is then marked `incomplete`.

- Weights are relative: a share is `weight / total`. As in NIP-57, if there are
  only `zap` tags and none has a weight, the split is equal; otherwise a tag
  without a weight is ignored.
- Only the first 3 usable recipients are kept.
- Because weights are relative, dropping a recipient would move their part to
  the others. `incomplete: true` is set when a tag is unusable, there are more
  than 3 recipients, or `credit` is `other` with no readable recipient (`shares`
  is then empty). A zero weight, or a `zap` tag NIP-57 leaves out, loses nothing
  and does not count.

`PhotoMetadata.credit` has three states:

| Value | Meaning | Show |
| --- | --- | --- |
| `{ kind: "uploader" }` | The uploader took the photo. | "Photo by" the uploader |
| `{ kind: "shares", shares, photographerIsFirst }` | Explicit shares. | "Photo by" `shares[0]` only if `photographerIsFirst` |
| the same with `incomplete: true` | Part or all of the split cannot be read. | The name only: no percentages, no tip |
| `undefined` | Nothing recorded (older photos). | "Uploaded by" |

`photographerIsFirst` is false for plain NIP-57 splits from other clients, and
when the photographer's own tag was unusable.

Code that shows or pays a split uses `getTipRecipients` in
`src/lib/nostr/tip-recipients.ts`, which returns `null` for an incomplete split.

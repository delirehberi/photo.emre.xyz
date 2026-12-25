/**
 * Kind 31922: Event Album (NIP-52 Time-based Calendar Event Album)
 * photo.emre.xyz
 */

import { NOSTR_KINDS } from '../config';
import {
  sanitizeCoordinate,
  sanitizePubkey,
  sanitizeText,
  sanitizeUrl,
} from '../sanitizer';
import type { NostrEvent, EventTemplate, EventAlbum } from '../types';

/**
 * Formats a canonical Nostr coordinate for an Event Album.
 * Format: 31922:<pubkey>:<d-tag>
 */
/**
 * Formats a canonical Nostr coordinate for an Event Album.
 * Format: <kind>:<pubkey>:<d-tag> (e.g. 31922:<pubkey>:<dTag> or 31923:<pubkey>:<dTag>)
 */
export function formatAlbumCoordinate(
  pubkey: string,
  dTag: string,
  kind: number = NOSTR_KINDS.EVENT_ALBUM,
): string {
  const cleanPubkey = sanitizePubkey(pubkey);
  if (!cleanPubkey) {
    throw new Error(`Invalid pubkey for coordinate: ${pubkey}`);
  }
  const cleanDTag = dTag.trim();
  if (!cleanDTag) {
    throw new Error('Album d-tag identifier cannot be empty');
  }
  const targetKind =
    kind && !Number.isNaN(kind) ? kind : NOSTR_KINDS.EVENT_ALBUM;
  return `${targetKind}:${cleanPubkey}:${cleanDTag}`;
}

/**
 * Parses a canonical Nostr coordinate string into its component parts.
 * Supports NIP-52 Calendar Event coordinates (31922, 31923) and parameterized replaceable kinds.
 */
export function parseAlbumCoordinate(coordinate: string): {
  kind: number;
  pubkey: string;
  dTag: string;
} {
  const sanitized = sanitizeCoordinate(coordinate);
  if (!sanitized) {
    throw new Error(`Invalid event coordinate: ${coordinate}`);
  }

  const [kindStr, pubkey, ...rest] = sanitized.split(':');
  const kind = Number.parseInt(kindStr, 10);
  const dTag = rest.join(':');

  if (Number.isNaN(kind) || kind <= 0) {
    throw new Error(`Invalid coordinate kind: ${kindStr}`);
  }

  return { kind, pubkey, dTag };
}

/**
 * Parses a NIP-52 Nostr event (Kind 31922 Date-based or Kind 31923 Time-based) into an EventAlbum entity.
 */
export function parseEventAlbum(event: NostrEvent): EventAlbum {
  const isSupportedKind =
    event.kind === NOSTR_KINDS.EVENT_ALBUM ||
    event.kind === NOSTR_KINDS.CALENDAR_EVENT_TIME;

  if (!isSupportedKind) {
    throw new Error(
      `Invalid event kind: expected ${NOSTR_KINDS.EVENT_ALBUM} or ${NOSTR_KINDS.CALENDAR_EVENT_TIME}, received ${event.kind}`,
    );
  }

  const pubkey = sanitizePubkey(event.pubkey);
  if (!pubkey) {
    throw new Error('Invalid author pubkey on Event Album');
  }

  let dTag = '';
  let title = '';
  let summary = '';
  let coverImage: string | undefined;
  let startDate: number | undefined;
  let endDate: number | undefined;
  let location: string | undefined;
  const tags: string[] = [];

  for (const tag of event.tags) {
    if (!Array.isArray(tag) || tag.length < 2) continue;
    const [tagName, tagValue] = tag;

    switch (tagName) {
      case 'd':
        dTag = tagValue.trim();
        break;
      case 'title':
      case 'name':
        if (!title) title = sanitizeText(tagValue, 200);
        break;
      case 'summary':
      case 'description':
        if (!summary) summary = sanitizeText(tagValue, 500);
        break;
      case 'image':
      case 'thumb':
        if (!coverImage) coverImage = sanitizeUrl(tagValue) || undefined;
        break;
      // Kind 31923 carries Unix seconds; Kind 31922 carries YYYY-MM-DD dates.
      // parseInt alone reads "2026-03-01" as 2026, so only all-digit tags are seconds.
      case 'start': {
        const parsed = /^\d+$/.test(tagValue)
          ? Number.parseInt(tagValue, 10)
          : Number.NaN;
        if (!Number.isNaN(parsed) && parsed > 0) {
          startDate = parsed;
        } else {
          const parsedDate = new Date(tagValue).getTime();
          if (!Number.isNaN(parsedDate) && parsedDate > 0) {
            startDate = Math.floor(parsedDate / 1000);
          }
        }
        break;
      }
      case 'end': {
        const parsed = /^\d+$/.test(tagValue)
          ? Number.parseInt(tagValue, 10)
          : Number.NaN;
        if (!Number.isNaN(parsed) && parsed > 0) {
          endDate = parsed;
        } else {
          const parsedDate = new Date(tagValue).getTime();
          if (!Number.isNaN(parsedDate) && parsedDate > 0) {
            endDate = Math.floor(parsedDate / 1000);
          }
        }
        break;
      }
      case 'location':
        location = sanitizeText(tagValue, 200);
        break;
      case 't': {
        const cleanTag = sanitizeText(tagValue, 50).toLowerCase();
        if (cleanTag && !tags.includes(cleanTag)) {
          tags.push(cleanTag);
        }
        break;
      }
    }
  }

  if (!dTag) {
    throw new Error('Missing mandatory "d" tag on Event Album');
  }

  const description = sanitizeText(event.content, 10000) || undefined;
  const coordinate = formatAlbumCoordinate(pubkey, dTag, event.kind);

  return {
    id: event.id,
    pubkey,
    dTag,
    title: title || dTag,
    summary: summary || title || dTag,
    description,
    coverImage,
    startDate,
    endDate,
    location,
    tags,
    coordinate,
    kind: event.kind,
    createdAt: event.created_at,
  };
}

/**
 * Creates an unsigned EventTemplate for a NIP-52 Event Album (Kind 31922 or 31923).
 */
export function createEventAlbumTemplate(params: {
  dTag: string;
  title: string;
  summary: string;
  kind?: number;
  description?: string;
  coverImage?: string;
  startDate?: number;
  endDate?: number;
  location?: string;
  tags?: string[];
  sourceCoordinate?: string;
  sourceEventId?: string;
}): EventTemplate {
  const cleanDTag = params.dTag.trim();
  if (!cleanDTag) {
    throw new Error('dTag is required to create an Event Album');
  }

  const tags: string[][] = [
    ['d', cleanDTag],
    ['title', params.title.trim()],
    ['summary', params.summary.trim()],
  ];

  if (params.coverImage?.trim()) {
    tags.push(['image', params.coverImage.trim()]);
  }

  if (params.startDate && params.startDate > 0) {
    tags.push(['start', params.startDate.toString()]);
  }

  if (params.endDate && params.endDate > 0) {
    tags.push(['end', params.endDate.toString()]);
  }

  if (params.location?.trim()) {
    tags.push(['location', params.location.trim()]);
  }

  if (params.sourceCoordinate?.trim()) {
    tags.push(['a', params.sourceCoordinate.trim(), '', 'source']);
  }

  if (params.sourceEventId?.trim()) {
    tags.push(['e', params.sourceEventId.trim(), '', 'source']);
  }

  if (params.tags && Array.isArray(params.tags)) {
    for (const tag of params.tags) {
      const clean = tag.trim().toLowerCase();
      if (clean) {
        tags.push(['t', clean]);
      }
    }
  }

  return {
    kind: params.kind || NOSTR_KINDS.EVENT_ALBUM,
    created_at: Math.floor(Date.now() / 1000),
    tags,
    content: params.description?.trim() || '',
  };
}

/** Tag names the album edit form rewrites. Everything else is copied through. */
export const ALBUM_EDIT_FORM_TAG_NAMES = [
  'd',
  'title',
  'name',
  'summary',
  'description',
  'image',
  'thumb',
  'start',
  'end',
  'location',
] as const;

const ALBUM_EDIT_FORM_TAG_NAME_SET = new Set<string>(ALBUM_EDIT_FORM_TAG_NAMES);

export interface EventAlbumEditFields {
  title: string;
  summary: string;
  description?: string;
  coverImage?: string;
  startDate?: number;
  endDate?: number;
  location?: string;
}

/**
 * True when the signed-in pubkey is the album author.
 */
export function isAlbumOwner(
  albumPubkey: string | null | undefined,
  userPubkey: string | null | undefined,
): boolean {
  if (!albumPubkey || !userPubkey) return false;
  return albumPubkey.toLowerCase() === userPubkey.toLowerCase();
}

/**
 * True when a newer (or otherwise different) replaceable version appeared.
 */
export function albumVersionChanged(
  loadedEventId: string | null | undefined,
  latestEventId: string | null | undefined,
): boolean {
  if (!loadedEventId || !latestEventId) return false;
  return loadedEventId !== latestEventId;
}

function pad2(value: number): string {
  return String(value).padStart(2, '0');
}

/**
 * Formats Unix seconds as a local `datetime-local` input value.
 */
export function unixSecondsToDatetimeLocal(
  unixSeconds: number | undefined,
): string {
  if (!unixSeconds || unixSeconds <= 0) return '';
  const date = new Date(unixSeconds * 1000);
  if (Number.isNaN(date.getTime())) return '';
  return `${date.getFullYear()}-${pad2(date.getMonth() + 1)}-${pad2(date.getDate())}T${pad2(date.getHours())}:${pad2(date.getMinutes())}`;
}

/**
 * Parses a `datetime-local` value into Unix seconds.
 */
export function datetimeLocalToUnixSeconds(value: string): number | undefined {
  const trimmed = value.trim();
  if (!trimmed) return undefined;
  const parsed = new Date(trimmed).getTime();
  if (Number.isNaN(parsed) || parsed <= 0) return undefined;
  return Math.floor(parsed / 1000);
}

function originalDateTagValue(
  event: NostrEvent,
  tagName: 'start' | 'end',
): string | undefined {
  for (const tag of event.tags) {
    if (Array.isArray(tag) && tag[0] === tagName && tag[1]) {
      return tag[1];
    }
  }
  return undefined;
}

/**
 * Writes start/end in the same shape the loaded event used.
 * Kind 31922 date-only tags stay YYYY-MM-DD; Unix-second tags stay numeric.
 */
export function formatAlbumDateTagValue(
  unixSeconds: number,
  originalValue: string | undefined,
  datetimeLocalValue?: string,
): string {
  if (originalValue && !/^\d+$/.test(originalValue.trim())) {
    if (datetimeLocalValue && datetimeLocalValue.trim().length >= 10) {
      return datetimeLocalValue.trim().slice(0, 10);
    }
    const date = new Date(unixSeconds * 1000);
    return `${date.getFullYear()}-${pad2(date.getMonth() + 1)}-${pad2(date.getDate())}`;
  }
  return unixSeconds.toString();
}

/**
 * Builds a replacement album event: same kind and `d` tag, updated form fields,
 * and every tag the form does not manage copied from the loaded event.
 */
export function createUpdatedEventAlbumTemplate(
  existing: NostrEvent,
  fields: EventAlbumEditFields,
  options?: {
    startDateLocal?: string;
    endDateLocal?: string;
  },
): EventTemplate {
  const parsed = parseEventAlbum(existing);
  const title = fields.title.trim();
  if (!title) {
    throw new Error('Title is required to update an Event Album');
  }

  const summary = fields.summary.trim() || title;
  const tags: string[][] = [
    ['d', parsed.dTag],
    ['title', title],
    ['summary', summary],
  ];

  const coverImage = fields.coverImage?.trim();
  if (coverImage) {
    const cleanCover = sanitizeUrl(coverImage);
    if (!cleanCover) {
      throw new Error('Cover image must be an http(s) URL');
    }
    tags.push(['image', cleanCover]);
  }

  if (fields.startDate && fields.startDate > 0) {
    tags.push([
      'start',
      formatAlbumDateTagValue(
        fields.startDate,
        originalDateTagValue(existing, 'start'),
        options?.startDateLocal,
      ),
    ]);
  }

  if (fields.endDate && fields.endDate > 0) {
    tags.push([
      'end',
      formatAlbumDateTagValue(
        fields.endDate,
        originalDateTagValue(existing, 'end'),
        options?.endDateLocal,
      ),
    ]);
  }

  if (fields.location?.trim()) {
    tags.push(['location', fields.location.trim()]);
  }

  for (const tag of existing.tags) {
    if (!Array.isArray(tag) || tag.length === 0) continue;
    const tagName = tag[0];
    if (!tagName || ALBUM_EDIT_FORM_TAG_NAME_SET.has(tagName)) continue;
    tags.push([...tag]);
  }

  return {
    kind: existing.kind,
    created_at: Math.floor(Date.now() / 1000),
    tags,
    content: fields.description?.trim() || '',
  };
}

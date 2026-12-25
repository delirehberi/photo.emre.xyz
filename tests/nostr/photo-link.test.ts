import { describe, it, expect } from 'vitest';
import {
  buildAlbumPreview,
  findLinkedPhoto,
  findLinkedPhotos,
  parsePhotoLink,
  previewImage,
  writePhotoLink,
  type AlbumPreviewInput,
  type PhotoLink,
} from '../../src/lib/nostr/photo-link';
import { pubkeyToNpub } from '../../src/lib/nostr/keys';
import { partitionPhotos } from '../../src/lib/nostr/partition';
import type { PhotoMetadata } from '../../src/lib/nostr/types';

const ANA = '32e1827635450ebb3c5a7d12c1f8e7b2b514439ac10a67eef3d9fd9c5c68e245';
const EMRE = '79be667ef9dcbbac55a06295ce870b07029bfcdb2dce28d959f2815b16f81798';
const HASH = 'a'.repeat(64);
const LEAD_HASH = 'b'.repeat(64);
const ALBUM_URL = 'https://photo.emre.xyz/album/naddr1example';

function photo(overrides: Partial<PhotoMetadata>): PhotoMetadata {
  return {
    id: 'photo',
    pubkey: ANA,
    url: 'https://blossom.example/photo.jpg',
    sha256: HASH,
    mimeType: 'image/jpeg',
    dimensions: { width: 3000, height: 2000, aspectRatio: 1.5 },
    albumCoordinate: `31922:${ANA}:berlin`,
    createdAt: 1700000000,
    ...overrides,
  };
}

const lead = photo({
  sha256: LEAD_HASH,
  url: 'https://blossom.example/lead.jpg',
  dimensions: { width: 800, height: 600, aspectRatio: 1.3333 },
});
const anasCopy = photo({ id: 'ana', credit: { kind: 'uploader' } });
const emresCopy = photo({ id: 'emre', pubkey: EMRE });

const profile = (pubkey: string, displayName: string) => ({
  pubkey,
  name: displayName,
  displayName,
  about: '',
  picture: '',
  createdAt: 1,
});

function preview(
  link: PhotoLink | null,
  overrides: Partial<AlbumPreviewInput> = {},
) {
  return buildAlbumPreview({
    album: { title: 'Berlin' },
    photos: [lead, anasCopy, emresCopy],
    profiles: { [ANA]: profile(ANA, 'Ana'), [EMRE]: profile(EMRE, 'Emre') },
    link,
    locale: 'en',
    albumUrl: ALBUM_URL,
    ...overrides,
  });
}

const parse = (query: string) => parsePhotoLink(new URLSearchParams(query));

describe('photo links', () => {
  it('accepts a hex or npub uploader and rejects anything but a hash', () => {
    const expected = { sha256: HASH, uploader: ANA };
    expect(parse(`photo=${HASH}&by=${ANA}`)).toEqual(expected);
    expect(parse(`photo=${HASH}&by=${pubkeyToNpub(ANA)}`)).toEqual(expected);
    expect(parse(`photo=${HASH}&by=nonsense`)?.uploader).toBeNull();
    expect(parse('photo=abc')).toBeNull();
    expect(parse(`by=${ANA}`)).toBeNull();
  });

  it('finds the copy of the named uploader', () => {
    const link = { sha256: HASH, uploader: EMRE };
    expect(findLinkedPhoto([anasCopy, emresCopy], link)).toBe(emresCopy);
  });

  it('picks neither copy for a hash-only link to a twice uploaded file', () => {
    const link = { sha256: HASH, uploader: null };
    expect(findLinkedPhoto([anasCopy, emresCopy], link)).toBeNull();
    expect(findLinkedPhotos([anasCopy, emresCopy], link)).toHaveLength(2);
    expect(findLinkedPhoto([emresCopy], link)).toBe(emresCopy);
  });

  it('replaces an earlier link without touching other parameters', () => {
    const url = new URL(`${ALBUM_URL}?by=${EMRE}&photo=${LEAD_HASH}&x=1`);
    writePhotoLink(url, anasCopy);
    expect(url.search).toBe(`?x=1&photo=${HASH}&by=${ANA}`);
  });

  it('keeps the same file of two attendees in the album', () => {
    const attendee = { ...anasCopy, id: 'other', pubkey: 'c'.repeat(64) };
    const { community } = partitionPhotos([emresCopy, attendee], ANA);
    expect(community).toHaveLength(2);
  });
});

describe('album preview tags', () => {
  it('shows the linked photo, its person and its link', () => {
    expect(preview({ sha256: HASH, uploader: ANA })).toEqual({
      title: 'Photo by Ana — Berlin — photo.emre.xyz',
      image: anasCopy.url,
      imageSize: { width: 3000, height: 2000 },
      shareUrl: `https://photo.emre.xyz/en/album/naddr1example?photo=${HASH}&by=${ANA}`,
      cacheable: true,
    });
  });

  it('names the uploader and keeps /en out of the Turkish link', () => {
    const turkish = preview({ sha256: HASH, uploader: EMRE }, { locale: 'tr' });
    expect(turkish.title).toContain('Emre');
    expect(turkish.shareUrl).not.toContain('/en/');
    expect(preview({ sha256: HASH, uploader: EMRE })).toMatchObject({
      title: 'Uploaded by Emre — Berlin — photo.emre.xyz',
      shareUrl: `https://photo.emre.xyz/en/album/naddr1example?photo=${HASH}&by=${EMRE}`,
    });
  });

  it.each([
    ['a plain album link', null, true],
    ['an unknown hash', { sha256: 'd'.repeat(64), uploader: null }, false],
    ['an ambiguous hash', { sha256: HASH, uploader: null }, true],
  ])('shows the album for %s', (_name, link, cacheable) => {
    expect(preview(link)).toEqual({
      title: 'Berlin — photo.emre.xyz',
      image: lead.url,
      imageSize: { width: 800, height: 600 },
      shareUrl: undefined,
      cacheable,
    });
  });

  it('states no image for an album without photos', () => {
    expect(preview(null, { photos: [] }).image).toBeUndefined();
  });

  it('uses the smaller version and its size when the server has one', () => {
    const large = photo({ url: 'https://media.emre.xyz/photo.jpg' });
    expect(previewImage(large)).toEqual({
      url: 'https://media.emre.xyz/photo.jpg?thumbnail=true',
      width: 750,
      height: 500,
    });
  });
});

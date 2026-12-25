import { describe, it, expect } from 'vitest';
import { renderToString } from 'react-dom/server';
import { EventAlbumEditor } from '../../src/components/events/EventAlbumEditor';
import { AlbumOwnerEditLink } from '../../src/components/events/AlbumOwnerEditLink';
import type {
  EventAlbum,
  NostrEvent,
  PhotoMetadata,
} from '../../src/lib/nostr/types';

const OWNER =
  '32e1827635450ebb3c5a7d12c1f8e7b2b514439ac10a67eef3d9fd9c5c68e245';

const event: NostrEvent = {
  id: 'album-v1',
  pubkey: OWNER,
  kind: 31922,
  created_at: 1700000000,
  tags: [
    ['d', 'berlin-hackathon'],
    ['title', 'Berlin Hackathon'],
    ['summary', 'Photos from Berlin'],
    ['location', 'Berlin, Germany'],
  ],
  content: 'Long description of event',
  sig: 'sig',
};

const photos: PhotoMetadata[] = [
  {
    id: 'p-1',
    pubkey: OWNER,
    url: 'https://media.emre.xyz/cover.jpg',
    sha256: 'e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855',
    mimeType: 'image/jpeg',
    dimensions: { width: 1200, height: 800, aspectRatio: 1.5 },
    albumCoordinate: `31922:${OWNER}:berlin-hackathon`,
    createdAt: 1700000100,
  },
];

const album: EventAlbum = {
  id: 'album-v1',
  pubkey: OWNER,
  dTag: 'berlin-hackathon',
  title: 'Berlin Hackathon',
  summary: 'Photos from Berlin',
  tags: [],
  coordinate: `31922:${OWNER}:berlin-hackathon`,
  createdAt: 1700000000,
};

describe('EventAlbumEditor SSR', () => {
  it('renders editable fields and album photos as cover choices', () => {
    const html = renderToString(
      <EventAlbumEditor
        event={event}
        photos={photos}
        locale="en"
        onSubmit={() => undefined}
      />,
    );

    expect(html).toContain('Edit album');
    expect(html).toContain('Berlin Hackathon');
    expect(html).toContain('Long description of event');
    expect(html).toContain('Berlin, Germany');
    expect(html).toContain('https://media.emre.xyz/cover.jpg');
    expect(html).toContain('berlin-hackathon');
    expect(html).toContain('kind');
    expect(html).toContain('31922');
  });

  it('warns when the album changed during editing', () => {
    const html = renderToString(
      <EventAlbumEditor
        event={event}
        photos={photos}
        locale="en"
        concurrentChange
        onReloadLatest={() => undefined}
        onSubmit={() => undefined}
      />,
    );

    expect(html).toContain('updated after you opened the editor');
    expect(html).toContain('Reload latest');
  });
});

describe('AlbumOwnerEditLink SSR', () => {
  it('renders nothing without a signed-in owner', () => {
    const html = renderToString(
      <AlbumOwnerEditLink
        album={album}
        albumPath="/album/berlin-hackathon"
        initialLocale="en"
      />,
    );
    expect(html).not.toContain('Edit album');
  });
});

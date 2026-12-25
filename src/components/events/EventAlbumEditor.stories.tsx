import type { Meta, StoryObj } from '@storybook/react';
import { EventAlbumEditor } from './EventAlbumEditor';
import type { NostrEvent, PhotoMetadata } from '@/lib/nostr/types';

const TEST_PUBKEY =
  '32e1827635450ebb3c5a7d12c1f8e7b2b514439ac10a67eef3d9fd9c5c68e245';

const mockEvent: NostrEvent = {
  id: 'album-edit-event-1',
  pubkey: TEST_PUBKEY,
  kind: 31922,
  created_at: 1700000000,
  tags: [
    ['d', 'berlin-hackathon-2026'],
    ['title', 'Nostr Berlin Hackathon 2026'],
    ['summary', 'Three days of decentralized building in Berlin.'],
    ['image', 'https://images.unsplash.com/photo-1516035069371-29a1b244cc32'],
    ['start', '1773000000'],
    ['end', '1773260000'],
    ['location', 'Berlin, Germany'],
    ['t', 'event-album'],
    ['t', 'hackathon'],
    ['a', '31923:somepubkey:source', '', 'source'],
  ],
  content: 'Workshops, Lightning demos, and a community photo album.',
  sig: 'sig',
};

const mockPhotos: PhotoMetadata[] = [
  {
    id: 'p-1',
    pubkey: TEST_PUBKEY,
    url: 'https://images.unsplash.com/photo-1516035069371-29a1b244cc32?auto=format&fit=crop&w=1200&q=80',
    sha256: 'e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855',
    mimeType: 'image/jpeg',
    dimensions: { width: 1200, height: 800, aspectRatio: 1.5 },
    albumCoordinate: `31922:${TEST_PUBKEY}:berlin-hackathon-2026`,
    summary: 'Opening keynote',
    createdAt: 1700000100,
  },
  {
    id: 'p-2',
    pubkey: TEST_PUBKEY,
    url: 'https://images.unsplash.com/photo-1511578314322-379afb476865?auto=format&fit=crop&w=1200&q=80',
    sha256: 'aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa',
    mimeType: 'image/jpeg',
    dimensions: { width: 1200, height: 800, aspectRatio: 1.5 },
    albumCoordinate: `31922:${TEST_PUBKEY}:berlin-hackathon-2026`,
    summary: 'Workshop floor',
    createdAt: 1700000200,
  },
];

const meta: Meta<typeof EventAlbumEditor> = {
  title: 'Events/EventAlbumEditor',
  component: EventAlbumEditor,
  parameters: {
    layout: 'padded',
  },
  args: {
    event: mockEvent,
    photos: mockPhotos,
    locale: 'en',
    onSubmit: async () => undefined,
  },
};

export default meta;
type Story = StoryObj<typeof EventAlbumEditor>;

export const Default: Story = {};

export const EmptyPhotos: Story = {
  args: {
    photos: [],
  },
};

export const ConcurrentChange: Story = {
  args: {
    concurrentChange: true,
    onReloadLatest: () => undefined,
  },
};

export const ErrorState: Story = {
  args: {
    errorMessage: 'Only the album owner can edit this album.',
  },
};

export const Submitting: Story = {
  args: {
    submitting: true,
  },
};

export const Turkish: Story = {
  args: {
    locale: 'tr',
  },
};

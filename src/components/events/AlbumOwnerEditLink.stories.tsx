import type { Meta, StoryObj } from '@storybook/react';
import { AlbumOwnerEditLink } from './AlbumOwnerEditLink';
import type { EventAlbum } from '@/lib/nostr/types';

const mockAlbum: EventAlbum = {
  id: 'album-1',
  pubkey: '32e1827635450ebb3c5a7d12c1f8e7b2b514439ac10a67eef3d9fd9c5c68e245',
  dTag: 'berlin-hackathon-2026',
  title: 'Nostr Berlin Hackathon 2026',
  summary: 'Three days of decentralized building in Berlin.',
  tags: ['hackathon'],
  coordinate:
    '31922:32e1827635450ebb3c5a7d12c1f8e7b2b514439ac10a67eef3d9fd9c5c68e245:berlin-hackathon-2026',
  createdAt: 1700000000,
};

const meta: Meta<typeof AlbumOwnerEditLink> = {
  title: 'Events/AlbumOwnerEditLink',
  component: AlbumOwnerEditLink,
  parameters: {
    layout: 'padded',
  },
};

export default meta;
type Story = StoryObj<typeof AlbumOwnerEditLink>;

export const HiddenWithoutOwnerSession: Story = {
  args: {
    album: mockAlbum,
    albumPath: '/album/berlin-hackathon-2026',
    initialLocale: 'en',
  },
};

export const MissingAlbum: Story = {
  args: {
    album: null,
    albumPath: '/album/berlin-hackathon-2026',
    initialLocale: 'tr',
  },
};

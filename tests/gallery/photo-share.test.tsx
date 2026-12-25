import { describe, it, expect, vi, afterEach } from 'vitest';
import { renderToString } from 'react-dom/server';
import { PhotoCopyChooser } from '../../src/components/gallery/PhotoCopyChooser';
import { shareLink } from '../../src/components/gallery/PhotoShareButton';
import type { PhotoMetadata } from '../../src/lib/nostr/types';

const data = { url: 'https://photo.emre.xyz/album/a?photo=b', title: 'Berlin' };

const failure = (name: string) =>
  vi.fn().mockRejectedValue(Object.assign(new Error(name), { name }));

describe('shareLink', () => {
  afterEach(() => vi.restoreAllMocks());

  it('uses the share menu when the device has one', async () => {
    const share = vi.fn().mockResolvedValue(undefined);
    const clipboard = { writeText: vi.fn() };

    expect(await shareLink(data, { share, clipboard })).toBe('shared');
    expect(share).toHaveBeenCalledWith(data);
    expect(clipboard.writeText).not.toHaveBeenCalled();
  });

  it('copies the link without a share menu, or when it fails', async () => {
    vi.spyOn(console, 'warn').mockImplementation(() => undefined);
    const clipboard = { writeText: vi.fn().mockResolvedValue(undefined) };

    expect(await shareLink(data, { clipboard })).toBe('copied');
    const share = failure('NotAllowedError');
    expect(await shareLink(data, { share, clipboard })).toBe('copied');
    expect(clipboard.writeText).toHaveBeenLastCalledWith(data.url);
  });

  it('copies nothing when the visitor closes the share menu', async () => {
    const clipboard = { writeText: vi.fn() };
    const share = failure('AbortError');

    expect(await shareLink(data, { share, clipboard })).toBe('cancelled');
    expect(clipboard.writeText).not.toHaveBeenCalled();
  });

  it('reports a browser that can neither share nor copy', async () => {
    expect(await shareLink(data, {})).toBe('failed');
  });
});

describe('PhotoCopyChooser', () => {
  const copy = (pubkey: string) =>
    ({
      pubkey,
      sha256: 'a'.repeat(64),
      url: 'https://blossom.example/photo.jpg',
    }) as PhotoMetadata;

  it('offers one choice per uploader', () => {
    const profile = (pubkey: string, displayName: string) => ({
      pubkey,
      name: displayName,
      displayName,
      about: '',
      picture: '',
      createdAt: 1,
    });
    const [ana, emre] = ['b'.repeat(64), 'c'.repeat(64)];
    const html = renderToString(
      <PhotoCopyChooser
        copies={[copy(ana), copy(emre)]}
        profiles={{
          [ana]: profile(ana, 'Ana'),
          [emre]: profile(emre, 'Emre'),
        }}
        onChoose={() => undefined}
      />,
    );

    expect(html).toContain('Ana');
    expect(html).toContain('Emre');
    expect(html.match(/<button/g)).toHaveLength(2);
  });
});

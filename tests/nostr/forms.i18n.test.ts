import { describe, it, expect } from 'vitest';
import { trDictionary } from '../../src/lib/i18n/tr';
import { enDictionary } from '../../src/lib/i18n/en';
import {
  createEventAlbumFormSchema,
  createOrganizationFormSchema,
  createPhotoUploadSchema,
} from '../../src/lib/nostr/schemas/forms';

const LOCALES = [
  { name: 'tr', dictionary: trDictionary },
  { name: 'en', dictionary: enDictionary },
] as const;

const VALID_SHA256 = 'a'.repeat(64);

function firstMessage(result: {
  success: boolean;
  error?: { issues: { message: string }[] };
}): string | undefined {
  return result.error?.issues[0]?.message;
}

describe.each(LOCALES)('form schemas ($name)', ({ dictionary }) => {
  const m = dictionary.validation;

  it('reports the localized URL message', () => {
    const result = createOrganizationFormSchema(m).safeParse({
      name: 'acme',
      website: 'not-a-url',
    });
    expect(firstMessage(result)).toBe(m.url);
  });

  it('reports localized NIP-05 and Lightning address messages', () => {
    const schema = createOrganizationFormSchema(m);
    expect(firstMessage(schema.safeParse({ name: 'acme', nip05: 'x' }))).toBe(
      m.nip05,
    );
    expect(firstMessage(schema.safeParse({ name: 'acme', lud16: 'x' }))).toBe(
      m.lightningAddress,
    );
  });

  it('interpolates limits into event title messages', () => {
    const result = createEventAlbumFormSchema(m).safeParse({
      title: 'ab',
      dTag: 'ok-slug',
      summary: 'long enough',
    });
    expect(firstMessage(result)).toBe(m.eventTitleMin.replace('{min}', '3'));
    expect(firstMessage(result)).not.toContain('{min}');
  });

  it('reports the localized slug format message', () => {
    const result = createEventAlbumFormSchema(m).safeParse({
      title: 'Title',
      dTag: 'Bad Slug',
      summary: 'long enough',
    });
    expect(firstMessage(result)).toBe(m.eventSlugFormat);
  });

  it('reports the localized photo size and mime messages', () => {
    const schema = createPhotoUploadSchema(m);
    const base = {
      fileName: 'a.jpg',
      fileSize: 1024,
      mimeType: 'image/jpeg',
      dimensions: { width: 10, height: 10 },
      sha256: VALID_SHA256,
    };
    expect(schema.safeParse(base).success).toBe(true);
    expect(
      firstMessage(schema.safeParse({ ...base, mimeType: 'text/plain' })),
    ).toBe(m.mimeTypeImage);
    expect(
      firstMessage(schema.safeParse({ ...base, fileSize: 101 * 1024 * 1024 })),
    ).toBe(m.fileSizeMax.replace('{max}', '100'));
  });
});

describe('validation dictionaries', () => {
  it('provide different text for tr and en', () => {
    expect(enDictionary.validation.url).not.toBe(trDictionary.validation.url);
  });
});

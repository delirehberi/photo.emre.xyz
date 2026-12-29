/**
 * Zod Form & Action Validation Schemas
 * photo.emre.xyz
 *
 * Provides type-safe runtime validation for:
 * - Event Album Creation (Kind 31922)
 * - Organization Profile Creation (Kind 0)
 * - Photo Upload Metadata (Kind 1063)
 *
 * Schemas are built per locale: every message comes from the i18n dictionary's
 * `validation` section, so callers pass `t.validation` of the active locale.
 */

import { z } from 'zod';
import type { Dictionary } from '@/lib/i18n/dictionary';

export type ValidationMessages = Dictionary['validation'];

const EVENT_TITLE_MIN = 3;
const EVENT_TITLE_MAX = 120;
const EVENT_SLUG_MIN = 2;
const EVENT_SLUG_MAX = 64;
const EVENT_SUMMARY_MIN = 5;
const EVENT_SUMMARY_MAX = 500;
const DESCRIPTION_MAX = 3000;
const LOCATION_MAX = 150;
const ORG_NAME_MIN = 2;
const ORG_NAME_MAX = 60;
const DISPLAY_NAME_MAX = 100;
const ABOUT_MAX = 2000;
const PHOTO_SUMMARY_MAX = 500;
const MAX_FILE_SIZE_MB = 100;
const BYTES_PER_MB = 1024 * 1024;

/** Fills `{min}` / `{max}` placeholders of a dictionary message. */
function fill(
  template: string,
  values: { min?: number; max?: number },
): string {
  return template
    .replace('{min}', String(values.min ?? ''))
    .replace('{max}', String(values.max ?? ''));
}

function emailLikeOrEmpty(message: string) {
  return z
    .string()
    .trim()
    .refine((val) => !val || /^[\w.-]+@[\w.-]+\.[a-z]{2,}$/i.test(val), {
      message,
    });
}

/**
 * Validation schema for Event Album Creation Form
 */
export function createEventAlbumFormSchema(m: ValidationMessages) {
  const urlOrEmpty = z
    .string()
    .trim()
    .refine((val) => !val || /^https?:\/\/.+/i.test(val), {
      message: m.url,
    });

  return z.object({
    title: z
      .string()
      .trim()
      .min(EVENT_TITLE_MIN, fill(m.eventTitleMin, { min: EVENT_TITLE_MIN }))
      .max(EVENT_TITLE_MAX, fill(m.eventTitleMax, { max: EVENT_TITLE_MAX })),
    dTag: z
      .string()
      .trim()
      .min(EVENT_SLUG_MIN, fill(m.eventSlugMin, { min: EVENT_SLUG_MIN }))
      .max(EVENT_SLUG_MAX, fill(m.eventSlugMax, { max: EVENT_SLUG_MAX }))
      .regex(/^[a-z0-9-]+$/, m.eventSlugFormat),
    summary: z
      .string()
      .trim()
      .min(
        EVENT_SUMMARY_MIN,
        fill(m.eventSummaryMin, { min: EVENT_SUMMARY_MIN }),
      )
      .max(
        EVENT_SUMMARY_MAX,
        fill(m.eventSummaryMax, { max: EVENT_SUMMARY_MAX }),
      ),
    description: z
      .string()
      .trim()
      .max(DESCRIPTION_MAX, m.descriptionMax)
      .optional(),
    location: z.string().trim().max(LOCATION_MAX, m.locationMax).optional(),
    coverImage: urlOrEmpty.optional(),
    startDateStr: z.string().trim().optional(),
    endDateStr: z.string().trim().optional(),
    tags: z.string().trim().optional(),
  });
}

export type EventAlbumFormValues = z.infer<
  ReturnType<typeof createEventAlbumFormSchema>
>;

/**
 * Validation schema for Organization Profile Creation Form
 */
export function createOrganizationFormSchema(m: ValidationMessages) {
  const urlOrEmpty = z
    .string()
    .trim()
    .refine((val) => !val || /^https?:\/\/.+/i.test(val), {
      message: m.url,
    });

  return z.object({
    name: z
      .string()
      .trim()
      .min(ORG_NAME_MIN, fill(m.orgNameMin, { min: ORG_NAME_MIN }))
      .max(ORG_NAME_MAX, fill(m.orgNameMax, { max: ORG_NAME_MAX }))
      .regex(/^[a-z0-9_-]+$/i, m.orgNameFormat),
    displayName: z
      .string()
      .trim()
      .max(DISPLAY_NAME_MAX, fill(m.displayNameMax, { max: DISPLAY_NAME_MAX }))
      .optional(),
    about: z
      .string()
      .trim()
      .max(ABOUT_MAX, fill(m.aboutMax, { max: ABOUT_MAX }))
      .optional(),
    picture: urlOrEmpty.optional(),
    banner: urlOrEmpty.optional(),
    website: urlOrEmpty.optional(),
    nip05: emailLikeOrEmpty(m.nip05).optional(),
    lud16: emailLikeOrEmpty(m.lightningAddress).optional(),
  });
}

export type OrganizationFormValues = z.infer<
  ReturnType<typeof createOrganizationFormSchema>
>;

/**
 * Validation schema for Photo Upload Metadata
 */
export function createPhotoUploadSchema(m: ValidationMessages) {
  return z.object({
    fileName: z.string().min(1, m.fileNameRequired),
    fileSize: z
      .number()
      .positive(m.fileSizePositive)
      .max(
        MAX_FILE_SIZE_MB * BYTES_PER_MB,
        fill(m.fileSizeMax, { max: MAX_FILE_SIZE_MB }),
      ),
    mimeType: z
      .string()
      .refine((mime) => mime.startsWith('image/'), m.mimeTypeImage),
    dimensions: z.object({
      width: z.number().int().positive(m.widthPositiveInt),
      height: z.number().int().positive(m.heightPositiveInt),
    }),
    sha256: z.string().regex(/^[a-f0-9]{64}$/i, m.sha256Invalid),
    summary: z
      .string()
      .trim()
      .max(PHOTO_SUMMARY_MAX, m.photoSummaryMax)
      .optional(),
  });
}

export type PhotoUploadValues = z.infer<
  ReturnType<typeof createPhotoUploadSchema>
>;

import { createHash, timingSafeEqual } from 'node:crypto';

import { z } from 'zod';

import { RESERVED_ADMIN_PATHS } from '../../lib/admin';

// Allow for the largest enrollment fields even when JSON uses Unicode escapes.
export const MAX_INSTALLATION_JSON_BYTES = 24 * 1024;

export const adminPathSchema = z.string().trim()
  .regex(/^\/[a-z0-9][a-z0-9-]{1,39}$/)
  .refine((path) => !RESERVED_ADMIN_PATHS.has(path), 'This path is reserved.');

export const installationInputSchema = z.object({
  siteName: z.string().trim().min(1).max(120),
  tagline: z.string().trim().max(120),
  siteDescription: z.string().trim().max(160),
  defaultLocale: z.enum(['th', 'en']),
  timezone: z.enum(['Asia/Bangkok', 'UTC']),
  adminPath: adminPathSchema,
  email: z.email().max(254),
}).strict();

export type InstallationInput = z.infer<typeof installationInputSchema>;

/**
 * The installer asks for one description, written in the language the site starts in, so that
 * is the column it goes in; the old single column keeps it too, as Settings does.
 */
export function installedDescription({ defaultLocale, siteDescription }: Pick<InstallationInput, 'defaultLocale' | 'siteDescription'>) {
  return {
    site_description: siteDescription,
    site_description_en: defaultLocale === 'en' ? siteDescription : '',
    site_description_th: defaultLocale === 'th' ? siteDescription : '',
  };
}

export function installationTokenMatches(actual: string, expected: string): boolean {
  const digest = (value: string) => createHash('sha256').update(value).digest();
  return timingSafeEqual(digest(actual), digest(expected));
}

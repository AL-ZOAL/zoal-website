/** Canonical public origin for all SEO URLs, schema IDs and sitemap entries. */
export const SEO_SITE_ORIGIN = 'https://www.alzoal.sa';

/** Verified public brand entity. */
export const SEO_BRAND_NAME = 'ZOAL';
export const SEO_BRAND_ALT_NAMES = ['ZOAL | زول', 'زول'];

/** Verified public support contact used in Organization / Store schema. */
export const SEO_SUPPORT_PHONE = '+966 56 769 9315';

/** Admin routes are private and must never expose a canonical URL. */
export function isAdminSeoPath(path: unknown): boolean {
  const value = String(path || '').split('?')[0].split('#')[0];
  return /^\/(?:ar\/)?admin(?:\/|$)/i.test(value);
}

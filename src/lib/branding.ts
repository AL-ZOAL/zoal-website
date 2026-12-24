import { BRANDING } from '../constants.ts';

/**
 * Canonical branding asset resolution shared by the frontend and the server.
 * The public site uses a dark theme, so the default logo must be the bright
 * gold crest. Earlier defaults are kept as aliases so existing database rows
 * keep working without a data migration.
 */
const OLD_DEFAULT_LOGO_PATHS = [
  '/images/branding/zoallogo.jpg',
  '/images/branding/zoallogo-transparent.png'
];

// Older local logo files that must never be shown as the active brand mark.
const LEGACY_LOGO_FRAGMENTS = [
  'logo.svg', 'logo-dark.svg', 'logo-light.svg',
  'zoal-logo.jpg', 'zoal-logo-4.jpg', 'zoal-logo-4.png',
  'zoal-main-logo.jpg', 'favicon.jpg',
  'zoal_logo_transparent.png', 'zoal_logo_1780833068149.png',
  'zoal_logo_fixed_1780848794781.png', 'zoal-main-logo.jpg.jpeg',
  'zoal logo,4-1.jpeg', 'zoal%20logo,4-1.jpeg',
  'zoal%20logo.4.jpeg', 'zoal logo.4.jpeg'
];

const isExternalAsset = (value: string): boolean => /^(https?:)?\/\//i.test(value) || value.startsWith('data:image/');

const isOldDefaultPath = (value: string): boolean =>
  OLD_DEFAULT_LOGO_PATHS.some((oldPath) => value === oldPath || value.endsWith(oldPath));

const isLegacyLocalLogo = (value: string): boolean =>
  !isExternalAsset(value) && LEGACY_LOGO_FRAGMENTS.some((legacy) => value.includes(legacy));

export const resolveBrandingLogo = (value: unknown, fallback: string = BRANDING.LOGO): string => {
  if (typeof value !== 'string') return fallback;
  const cleaned = value.trim();
  if (!cleaned) return fallback;
  if (isOldDefaultPath(cleaned) || isLegacyLocalLogo(cleaned)) return fallback;
  return cleaned;
};

export const resolveBrandingFavicon = (value: unknown): string => {
  if (typeof value !== 'string') return BRANDING.FAVICON;
  const cleaned = value.trim();
  if (!cleaned) return BRANDING.FAVICON;
  if (
    cleaned === BRANDING.FAVICON ||
    cleaned.endsWith(BRANDING.FAVICON)
  ) {
    return cleaned;
  }
  if (
    isOldDefaultPath(cleaned) ||
    cleaned === BRANDING.LOGO ||
    cleaned === BRANDING.LOGO_DARK ||
    cleaned === BRANDING.LOGO_LIGHT ||
    isLegacyLocalLogo(cleaned)
  ) {
    return BRANDING.FAVICON;
  }
  return cleaned;
};

export const resolveSocialImage = (value: unknown): string => {
  if (typeof value !== 'string') return BRANDING.SOCIAL_IMAGE;
  const cleaned = value.trim();
  if (!cleaned) return BRANDING.SOCIAL_IMAGE;
  if (
    cleaned === BRANDING.SOCIAL_IMAGE ||
    cleaned.endsWith(BRANDING.SOCIAL_IMAGE)
  ) {
    return cleaned;
  }
  if (
    isOldDefaultPath(cleaned) ||
    cleaned === BRANDING.LOGO ||
    cleaned === BRANDING.LOGO_DARK ||
    cleaned === BRANDING.LOGO_LIGHT ||
    cleaned === BRANDING.FAVICON ||
    isLegacyLocalLogo(cleaned)
  ) {
    return BRANDING.SOCIAL_IMAGE;
  }
  return cleaned;
};

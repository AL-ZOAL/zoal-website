/**
 * Centralized production assets for the AL ZOAL platform.
 * These paths remain stable across deployments and code updates.
 */

export const BRANDING = {
  LOGO: '/images/branding/zoallogo-transparent.png',
  LOGO_DARK: '/images/branding/zoallogo-transparent.png',
  LOGO_LIGHT: '/images/branding/zoallogo-transparent.png',
  FAVICON: '/images/branding/zoallogo-favicon.png',
  SOCIAL_IMAGE: '/images/branding/zoallogo-og.jpg'
};

/** Fixed physical location of the ZOAL flagship store in Al Hofuf. Map pins must never move it. */
export const ZOAL_BRANCH = {
  name: 'ZOAL Flagship Store',
  address: 'Abu Bakr As Siddiq Rd, Almuallimeen, Al Hofuf 36361, Saudi Arabia',
  lat: 25.36791195179952,
  lng: 49.57307052488341,
} as const;

/** Public social profiles used for business schema sameAs and footer links. */
export const ZOAL_SOCIAL_PROFILES = [
  'https://www.tiktok.com/@alzoal_',
  'https://www.tiktok.com/@alzool.alragi2024',
  'https://www.facebook.com/profile.php?id=61580938591764'
] as const;

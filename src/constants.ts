/**
 * Centralized production assets for the AL ZOAL platform.
 * These paths remain stable across deployments and code updates.
 */

export const BRANDING = {
  LOGO: '/images/branding/zoallogo.jpg',
  LOGO_DARK: '/images/branding/zoallogo.jpg',
  LOGO_LIGHT: '/images/branding/zoallogo.jpg',
  FAVICON: '/images/branding/zoallogo.jpg',
  SOCIAL_IMAGE: '/images/branding/zoallogo.jpg'
};

/** Fixed physical location of the ZOAL flagship store in Al Hofuf. Map pins must never move it. */
export const ZOAL_BRANCH = {
  name: 'ZOAL Al Hofuf Flagship Lounge',
  address: 'Abu Bakr As Siddiq Rd, Almuallimeen, Al Hofuf 36361, Saudi Arabia',
  streetAddress: 'Abu Bakr As Siddiq Rd, Almuallimeen',
  addressLocality: 'Al Hofuf',
  addressRegion: 'Eastern Province',
  postalCode: '36361',
  addressCountry: 'SA',
  lat: 25.367976,
  lng: 49.573064,
} as const;

/** Public social profiles used for business schema sameAs and footer links. */
export const ZOAL_SOCIAL_PROFILES = [
  'https://www.tiktok.com/@alzoal_',
  'https://www.tiktok.com/@alzool.alragi2024',
  'https://www.facebook.com/profile.php?id=61580938591764'
] as const;

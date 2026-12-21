/**
 * Centralized production assets for the AL ZOAL platform.
 * These paths remain stable across deployments and code updates.
 */

export const BRANDING = {
  LOGO: '/images/branding/zoallogo.jpg',
  LOGO_DARK: '/images/branding/zoallogo.jpg',
  LOGO_LIGHT: '/images/branding/zoallogo.jpg',
  FAVICON: '/images/branding/zoallogo-favicon.png',
  SOCIAL_IMAGE: '/images/branding/zoallogo-og.jpg'
};

/** Fixed physical location of the ZOAL flagship store in Al Hofuf. Map pins must never move it. */
export const ZOAL_BRANCH = {
  name: 'ZOAL Flagship Store',
  address: '9H9F+57P, Abu Bakr As Siddiq Rd, Almuallimeen, Al Hofuf 36361, Saudi Arabia',
  lat: 25.36791195179952,
  lng: 49.57307052488341,
} as const;

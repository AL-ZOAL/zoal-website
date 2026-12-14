/**
 * Centralized production assets for the AL ZOAL platform.
 * These paths remain stable across deployments and code updates.
 */

export const BRANDING = {
  LOGO: '/images/branding/zoal%20logo.4.jpeg',
  LOGO_DARK: '/images/branding/zoal%20logo.4.jpeg',
  LOGO_LIGHT: '/images/branding/zoal%20logo.4.jpeg',
  FAVICON: '/images/branding/zoal%20logo.4.jpeg'
};

/** Fixed physical location of the ZOAL flagship store in Al Hofuf. Map pins must never move it. */
export const ZOAL_BRANCH = {
  name: 'ZOAL Flagship Store',
  address: '9H9F+57P, Abu Bakr As Siddiq Rd, Almuallimeen, Al Hofuf 36361, Saudi Arabia',
  lat: 25.36791195179952,
  lng: 49.57307052488341,
} as const;

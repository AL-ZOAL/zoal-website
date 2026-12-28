/**
 * Centralized production assets for the AL ZOAL platform.
 * These paths remain stable across deployments and code updates.
 */

export const BRANDING = {
  /** Bright gold crest with transparency, for the dark site theme. */
  LOGO: '/images/branding/zoallogo-crest.png',
  LOGO_DARK: '/images/branding/zoallogo-crest.png',
  /** Dark-on-light transparent crest, kept for light surfaces only. */
  LOGO_LIGHT: '/images/branding/zoallogo-transparent.png',
  FAVICON: '/images/branding/zoallogo-favicon.png',
  APPLE_TOUCH_ICON: '/images/branding/zoallogo-apple-touch-icon.png',
  SOCIAL_IMAGE: '/images/branding/zoallogo-og.jpg'
};

/** Canonical brand entity for titles and structured data. */
export const ZOAL_BRAND = {
  canonicalName: 'ZOAL | زول',
  alternateNames: ['AL-ZOAL', 'متجر زول', 'زول'],
  /** Phonetic typos covered only in About copy, never as doorway pages. */
  typoAliases: ['زاله', 'محل ازال'],
  geoFocus: ['Al Hofuf', 'Al Ahsa', 'Dammam', 'Saudi Arabia', 'GCC']
} as const;

/** Fixed physical location of the ZOAL flagship store in Al Hofuf. Map pins must never move it. */
export const ZOAL_BRANCH = {
  name: 'ZOAL Al Hofuf Flagship Lounge',
  address: 'Abu Bakr As Siddiq Rd, Almuallimeen, Al Hofuf 36361, Saudi Arabia',
  streetAddress: 'Abu Bakr As Siddiq Rd, Almuallimeen',
  addressLocality: 'Al Hofuf',
  addressRegion: 'Al Ahsa',
  postalCode: '36361',
  addressCountry: 'SA',
  lat: 25.367976,
  lng: 49.573064,
} as const;

/** Flagship and service locations used by Organization/Store structured data. */
export const ZOAL_BRANCHES = [
  {
    id: 'al-hofuf',
    name: 'ZOAL Al Hofuf Flagship Lounge',
    isFlagship: true,
    streetAddress: 'Abu Bakr As Siddiq Rd, Almuallimeen',
    addressLocality: 'Al Hofuf',
    addressRegion: 'Al Ahsa',
    postalCode: '36361',
    addressCountry: 'SA',
    lat: 25.367976,
    lng: 49.573064,
  },
  {
    id: 'dammam',
    name: 'ZOAL Dammam Service Location',
    isFlagship: false,
    addressLocality: 'Dammam',
    addressRegion: 'Eastern Province',
    addressCountry: 'SA',
  }
] as const;

/** Public social profiles used for business schema sameAs and footer links. */
export const ZOAL_SOCIAL_PROFILES = [
  'https://www.tiktok.com/@alzoal_',
  'https://www.tiktok.com/@alzool.alragi2024',
  'https://www.facebook.com/profile.php?id=61580938591764'
] as const;

import { stripLanguagePrefix } from '../lib/languageUrls';

export const COOKIE_PREFERENCES_KEY = 'zoal_cookie_preferences';

export interface StoredCookiePreferences {
  accepted?: boolean;
  essential?: boolean;
  analytics?: boolean;
  marketing?: boolean;
  preferences?: boolean;
  timestamp?: number;
}

export type ConsentCategory = 'analytics' | 'marketing' | 'any';

const LOCAL_OR_PREVIEW_HOST_PATTERNS = [
  /^localhost$/i,
  /^127\./,
  /^0\.0\.0\.0$/,
  /^\[?::1\]?$/,
  /^10\./,
  /^192\.168\./,
  /^172\.(1[6-9]|2\d|3[0-1])\./,
  /\.local$/i,
  /\.localhost$/i,
  /\.vercel\.app$/i,
  /\.netlify\.app$/i,
  /\.pages\.dev$/i,
  /\.onrender\.com$/i,
  /\.railway\.app$/i,
  /\.fly\.dev$/i,
  /\.github\.dev$/i,
  /\.replit\.dev$/i,
  /\.replit\.app$/i,
  /\.csb\.app$/i,
  /\.stackblitz\.io$/i,
  /(^|\.)preview\./i,
  /(^|\.)staging\./i,
  /\.trycloudflare\.com$/i,
  /\.ngrok(-free)?\.(app|io)$/i
];

export function readCookiePreferences(): StoredCookiePreferences | null {
  if (typeof window === 'undefined') return null;
  try {
    const raw = window.localStorage.getItem(COOKIE_PREFERENCES_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    return parsed && typeof parsed === 'object' ? parsed : null;
  } catch {
    return null;
  }
}

export function hasAnalyticsConsent(): boolean {
  const preferences = readCookiePreferences();
  return preferences?.accepted === true && preferences?.analytics === true;
}

export function hasMarketingConsent(): boolean {
  const preferences = readCookiePreferences();
  return preferences?.accepted === true && preferences?.marketing === true;
}

export function hasAnalyticsOrMarketingConsent(): boolean {
  return hasAnalyticsConsent() || hasMarketingConsent();
}

export function isLocalOrPreviewHost(
  hostname = typeof window !== 'undefined' ? window.location.hostname : ''
): boolean {
  const host = String(hostname || '').trim().toLowerCase().replace(/\.$/, '');
  if (!host) return true;
  return LOCAL_OR_PREVIEW_HOST_PATTERNS.some((pattern) => pattern.test(host));
}

export function isAdminPath(
  pathname = typeof window !== 'undefined' ? window.location.pathname : '',
  hash = typeof window !== 'undefined' ? window.location.hash : ''
): boolean {
  const normalPath = stripLanguagePrefix(pathname || '/').toLowerCase();
  const hashPath = stripLanguagePrefix((hash || '').replace(/^#/, '') || '/').toLowerCase();
  const adminPattern = /^\/admin(\/|$)/;
  return adminPattern.test(normalPath) || adminPattern.test(hashPath);
}

export function shouldEnableAnalytics(): boolean {
  if (typeof window === 'undefined') return false;
  if (!window.location) return false;
  if (isLocalOrPreviewHost(window.location.hostname)) return false;
  if (isAdminPath(window.location.pathname, window.location.hash)) return false;
  return true;
}

export function canInitializeAnalytics(category: ConsentCategory): boolean {
  if (!shouldEnableAnalytics()) return false;
  if (category === 'analytics') return hasAnalyticsConsent();
  if (category === 'marketing') return hasMarketingConsent();
  return hasAnalyticsOrMarketingConsent();
}

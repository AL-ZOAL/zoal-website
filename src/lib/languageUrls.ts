/**
 * URL helpers for the Arabic `/ar` path prefix.
 * English pages keep the clean path (for example `/portfolio`).
 * Arabic pages use the same path with `/ar` in front (for example `/ar/portfolio`).
 */

export type SiteLanguage = 'en' | 'ar';

export function isArabicPath(pathname: string): boolean {
  return pathname === '/ar' || pathname.startsWith('/ar/');
}

/** Remove the `/ar` prefix and return a normal English path. */
export function stripLanguagePrefix(pathname: string): string {
  const path = pathname || '/';
  if (!isArabicPath(path)) return path;
  const rest = path.slice(3);
  return rest === '' ? '/' : rest;
}

export function getLanguageFromPath(pathname: string): SiteLanguage {
  return isArabicPath(pathname || '/') ? 'ar' : 'en';
}

/**
 * Build a language-specific path. The input may contain a query and hash,
 * for example `/store?product=abc`. The `/ar` prefix is removed first, so
 * this function is safe to call more than once.
 */
export function localizedPath(pathWithQuery: string, lang: SiteLanguage): string {
  const match = /^([^?#]*)(.*)$/.exec(pathWithQuery || '/');
  const base = stripLanguagePrefix(match?.[1] || '/') || '/';
  const suffix = match?.[2] || '';
  if (lang !== 'ar') return `${base}${suffix}`;
  const prefixed = base === '/' ? '/ar' : `/ar${base.startsWith('/') ? base : `/${base}`}`;
  return `${prefixed}${suffix}`;
}

/**
 * Convert an old `?lang=ar` (or `?lang=en`) URL to its path-prefixed form.
 * Returns null when the URL does not carry a language query parameter.
 */
export function legacyLanguageRedirect(pathname: string, search: string): string | null {
  if (!search) return null;
  const params = new URLSearchParams(search);
  if (!params.has('lang')) return null;
  const requested = (params.get('lang') || '').trim().toLowerCase();
  params.delete('lang');
  const cleanBase = stripLanguagePrefix(pathname || '/') || '/';
  const targetPath = localizedPath(cleanBase, requested === 'ar' ? 'ar' : 'en');
  const query = params.toString();
  return `${targetPath}${query ? `?${query}` : ''}`;
}

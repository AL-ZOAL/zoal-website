/**
 * Analytics guardrails: tracking loads only on the production public host,
 * never on /admin routes or preview/local hosts, and only after the visitor
 * accepted analytics or marketing cookies.
 */
export function hasAnalyticsConsent(): boolean {
  try {
    const raw = localStorage.getItem('zoal_cookie_preferences');
    if (!raw) return false;
    const preferences = JSON.parse(raw);
    return preferences?.accepted === true && (
      preferences?.analytics === true || preferences?.marketing === true
    );
  } catch {
    return false;
  }
}

export function isAnalyticsHostAllowed(): boolean {
  if (typeof window === 'undefined') return false;
  const hostname = window.location.hostname.toLowerCase();
  return hostname === 'www.alzoal.sa' || hostname === 'alzoal.sa';
}

export function isAdminAnalyticsPath(): boolean {
  if (typeof window === 'undefined') return false;
  return /^\/(?:ar\/)?admin(?:\/|$)/i.test(window.location.pathname);
}

export function canLoadAnalytics(): boolean {
  return isAnalyticsHostAllowed() && !isAdminAnalyticsPath() && hasAnalyticsConsent();
}

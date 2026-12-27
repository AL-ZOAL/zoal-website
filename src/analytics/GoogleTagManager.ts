declare global {
  interface Window {
    dataLayer?: any[];
    __zoalGtmContainerId?: string;
  }
}

let isGoogleTagManagerLoaded = false;
let gtmConfigPromise: Promise<string> | null = null;
const GTM_ID_PATTERN = /^GTM-[A-Z0-9]{5,10}$/;

function hasAnalyticsOrMarketingConsent(): boolean {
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

function hasAnalyticsConsent(): boolean {
  try {
    const raw = localStorage.getItem('zoal_cookie_preferences');
    if (!raw) return false;
    const preferences = JSON.parse(raw);
    return preferences?.accepted === true && preferences?.analytics === true;
  } catch {
    return false;
  }
}

async function loadPublicGtmContainerId(): Promise<string> {
  try {
    const response = await fetch('/api/gtm-config', { headers: { Accept: 'application/json' } });
    if (!response.ok) return '';
    const data = await response.json();
    if (!data?.enabled) return '';
    if (data.consentRequired !== false && !hasAnalyticsOrMarketingConsent()) return '';

    const value = typeof data.containerId === 'string' ? data.containerId.trim().toUpperCase() : '';
    return GTM_ID_PATTERN.test(value) ? value : '';
  } catch {
    return '';
  }
}

function getPublicGtmContainerId(): Promise<string> {
  if (!gtmConfigPromise) gtmConfigPromise = loadPublicGtmContainerId();
  return gtmConfigPromise;
}

export async function initializeGoogleTagManager(): Promise<void> {
  if (typeof window === 'undefined' || isGoogleTagManagerLoaded) return;
  if (!hasAnalyticsOrMarketingConsent()) return;

  const containerId = await getPublicGtmContainerId();
  if (!containerId || document.getElementById('zoal-gtm-loader')) return;

  try {
    window.dataLayer = window.dataLayer || [];
    window.dataLayer.push({ 'gtm.start': Date.now(), event: 'gtm.js' });

    const script = document.createElement('script');
    script.id = 'zoal-gtm-loader';
    script.async = true;
    script.src = `https://www.googletagmanager.com/gtm.js?id=${encodeURIComponent(containerId)}`;
    script.dataset.zoalGtm = containerId;

    script.addEventListener('load', () => {
      isGoogleTagManagerLoaded = true;
      window.__zoalGtmContainerId = containerId;
    });
    script.addEventListener('error', () => {
      console.warn('[GTM] Failed to load configured container:', containerId);
    });

    document.head.appendChild(script);
  } catch (error) {
    console.error('[GTM] Initialization failed:', error);
  }
}

export function watchGoogleTagManagerConsent(): () => void {
  if (typeof window === 'undefined') return () => undefined;
  const handleConsentChange = () => { void initializeGoogleTagManager(); };
  window.addEventListener('zoal-cookie-preferences-changed', handleConsentChange);
  return () => window.removeEventListener('zoal-cookie-preferences-changed', handleConsentChange);
}

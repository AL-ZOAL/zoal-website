import { initializeMetricool } from './Metricool';
import { initializeMetaPixel } from './MetaPixel';
import { initializeGoogleAnalytics } from './GoogleAnalytics';
import { initializeTikTokPixel } from './TikTokPixel';
import { initializeClarity } from './Clarity';
import { initializeGoogleTagManager } from './GoogleTagManager';
import {
  canInitializeAnalytics,
  hasAnalyticsConsent,
  hasMarketingConsent,
  shouldEnableAnalytics
} from './consent';

export {
  initializeMetricool,
  initializeMetaPixel,
  initializeGoogleAnalytics,
  initializeTikTokPixel,
  initializeClarity,
  initializeGoogleTagManager
};

export {
  canInitializeAnalytics,
  hasAnalyticsConsent,
  hasAnalyticsOrMarketingConsent,
  hasMarketingConsent,
  isAdminPath,
  isLocalOrPreviewHost,
  readCookiePreferences,
  shouldEnableAnalytics
} from './consent';

export function initializeAnalytics(): void {
  if (!shouldEnableAnalytics()) return;

  if (hasAnalyticsConsent()) {
    initializeMetricool();
    initializeGoogleAnalytics();
    initializeClarity();
  }
  if (hasMarketingConsent()) {
    initializeMetaPixel();
    initializeTikTokPixel();
  }
  if (canInitializeAnalytics('any')) {
    void initializeGoogleTagManager();
  }
}

export function watchAnalyticsConsent(): () => void {
  if (typeof window === 'undefined') return () => undefined;
  const handleConsentChange = () => initializeAnalytics();
  window.addEventListener('zoal-cookie-preferences-changed', handleConsentChange);
  return () => window.removeEventListener('zoal-cookie-preferences-changed', handleConsentChange);
}

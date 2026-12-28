import test from 'node:test';
import assert from 'node:assert/strict';

import {
  canInitializeAnalytics,
  hasAnalyticsConsent,
  hasAnalyticsOrMarketingConsent,
  hasMarketingConsent,
  isAdminPath,
  isLocalOrPreviewHost,
  shouldEnableAnalytics
} from '../src/analytics/consent.ts';
import { initializeGoogleAnalytics } from '../src/analytics/GoogleAnalytics.ts';
import { initializeMetaPixel } from '../src/analytics/MetaPixel.ts';
import { initializeTikTokPixel } from '../src/analytics/TikTokPixel.ts';
import { initializeClarity } from '../src/analytics/Clarity.ts';
import { initializeMetricool } from '../src/analytics/Metricool.ts';

function setupBrowser({ hostname = 'alzoal.sa', pathname = '/', hash = '', prefs = null } = {}) {
  const scripts = [];
  const storage = new Map();
  if (prefs !== null) storage.set('zoal_cookie_preferences', JSON.stringify(prefs));

  const firstScript = {
    parentNode: {
      insertBefore(node) {
        scripts.push(node);
        return node;
      }
    }
  };
  const document = {
    head: {
      appendChild(node) {
        scripts.push(node);
        return node;
      }
    },
    createElement(tag) {
      return { tagName: String(tag).toUpperCase(), addEventListener() {}, style: {}, dataset: {} };
    },
    getElementsByTagName() {
      return [firstScript];
    },
    querySelector() {
      return null;
    },
    getElementById() {
      return null;
    }
  };
  const window = {
    location: {
      hostname,
      pathname,
      hash,
      href: `https://${hostname}${pathname}${hash}`
    },
    localStorage: {
      getItem(key) {
        return storage.has(key) ? storage.get(key) : null;
      },
      setItem(key, value) {
        storage.set(key, value);
      }
    },
    addEventListener() {},
    removeEventListener() {},
    dispatchEvent() {},
    setTimeout,
    clearTimeout
  };
  globalThis.window = window;
  globalThis.document = document;
  globalThis.localStorage = window.localStorage;
  return { window, document, scripts, storage };
}

const analyticsConsent = { accepted: true, essential: true, analytics: true, marketing: false, preferences: true };
const marketingConsent = { accepted: true, essential: true, analytics: false, marketing: true, preferences: true };

test('consent helper requires accepted explicit category consent', () => {
  setupBrowser({ prefs: null });
  assert.equal(hasAnalyticsConsent(), false);
  assert.equal(hasMarketingConsent(), false);
  assert.equal(hasAnalyticsOrMarketingConsent(), false);
  assert.equal(canInitializeAnalytics('any'), false);

  setupBrowser({ prefs: { accepted: false, analytics: true, marketing: true } });
  assert.equal(hasAnalyticsConsent(), false);
  assert.equal(hasMarketingConsent(), false);

  setupBrowser({ prefs: analyticsConsent });
  assert.equal(hasAnalyticsConsent(), true);
  assert.equal(hasMarketingConsent(), false);
  assert.equal(canInitializeAnalytics('analytics'), true);
  assert.equal(canInitializeAnalytics('marketing'), false);
  assert.equal(canInitializeAnalytics('any'), true);

  setupBrowser({ prefs: marketingConsent });
  assert.equal(hasAnalyticsConsent(), false);
  assert.equal(hasMarketingConsent(), true);
  assert.equal(canInitializeAnalytics('analytics'), false);
  assert.equal(canInitializeAnalytics('marketing'), true);
  assert.equal(canInitializeAnalytics('any'), true);
});

test('admin paths and local or preview hosts suppress analytics', () => {
  setupBrowser({ prefs: analyticsConsent, hostname: 'www.alzoal.sa', pathname: '/store' });
  assert.equal(shouldEnableAnalytics(), true);

  for (const pathname of ['/admin', '/admin/products', '/ar/admin', '/admin/']) {
    setupBrowser({ prefs: analyticsConsent, hostname: 'www.alzoal.sa', pathname });
    assert.equal(isAdminPath(pathname), true, pathname);
    assert.equal(shouldEnableAnalytics(), false, pathname);
    assert.equal(canInitializeAnalytics('analytics'), false, pathname);
  }

  for (const hostname of ['localhost', '127.0.0.1', 'preview.vercel.app', 'branch.preview.example', 'zoal.local']) {
    setupBrowser({ prefs: analyticsConsent, hostname, pathname: '/store' });
    assert.equal(isLocalOrPreviewHost(hostname), true, hostname);
    assert.equal(shouldEnableAnalytics(), false, hostname);
  }
});

test('all analytics providers stay idle without consent or on /admin', () => {
  let env = setupBrowser({ hostname: 'www.alzoal.sa', pathname: '/store', prefs: null });
  initializeGoogleAnalytics('G-TEST123456');
  initializeMetaPixel('1234567890');
  initializeTikTokPixel('TESTPIXEL');
  initializeClarity('testclarity');
  initializeMetricool();
  assert.equal(env.scripts.length, 0);
  assert.equal(env.window.gtag, undefined);
  assert.equal(env.window.fbq, undefined);
  assert.equal(env.window.ttq, undefined);
  assert.equal(env.window.clarity, undefined);
  assert.equal(env.window.beTracker, undefined);

  env = setupBrowser({ hostname: 'www.alzoal.sa', pathname: '/admin', prefs: { ...analyticsConsent, marketing: true } });
  initializeGoogleAnalytics('G-TEST123456');
  initializeMetaPixel('1234567890');
  initializeTikTokPixel('TESTPIXEL');
  initializeClarity('testclarity');
  initializeMetricool();
  assert.equal(env.scripts.length, 0);
  assert.equal(env.window.gtag, undefined);
  assert.equal(env.window.fbq, undefined);
  assert.equal(env.window.ttq, undefined);
  assert.equal(env.window.clarity, undefined);
  assert.equal(env.window.beTracker, undefined);
});

test('providers load only with the matching consent category on a public host', () => {
  let env = setupBrowser({ hostname: 'www.alzoal.sa', pathname: '/store', prefs: analyticsConsent });
  initializeGoogleAnalytics('G-TEST123456');
  assert.equal(env.scripts.some((script) => String(script.src).includes('googletagmanager.com/gtag/js')), true);
  assert.ok(env.window.dataLayer.some((entry) => entry?.[0] === 'config' && entry?.[1] === 'G-TEST123456'));

  env = setupBrowser({ hostname: 'www.alzoal.sa', pathname: '/store', prefs: analyticsConsent });
  initializeMetaPixel('1234567890');
  initializeTikTokPixel('TESTPIXEL');
  assert.equal(env.scripts.some((script) => String(script.src).includes('connect.facebook.net')), false);
  assert.equal(env.scripts.some((script) => String(script.src).includes('analytics.tiktok.com')), false);

  env = setupBrowser({ hostname: 'www.alzoal.sa', pathname: '/store', prefs: marketingConsent });
  env.window.ttq = { page() {} };
  initializeMetaPixel('1234567890');
  initializeTikTokPixel('TESTPIXEL');
  assert.equal(env.scripts.some((script) => String(script.src).includes('connect.facebook.net')), true);
  assert.equal(env.scripts.some((script) => String(script.src).includes('analytics.tiktok.com')), true);
  assert.ok(env.window.fbq.queue.some((entry) => entry?.[0] === 'track' && entry?.[1] === 'PageView'));

  env = setupBrowser({ hostname: 'www.alzoal.sa', pathname: '/store', prefs: analyticsConsent });
  initializeClarity('testclarity');
  initializeMetricool();
  assert.equal(env.scripts.some((script) => String(script.src).includes('clarity.ms/tag/testclarity')), true);
  assert.equal(env.scripts.some((script) => String(script.src).includes('tracker.metricool.com')), true);
});

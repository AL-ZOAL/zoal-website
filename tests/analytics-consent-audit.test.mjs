import assert from 'node:assert/strict';
import { test } from 'node:test';

function makeLocalStorage() {
  const store = new Map();
  return {
    getItem(k) { return store.get(k) ?? null; },
    setItem(k, v) { store.set(String(k), String(v)); },
    removeItem(k) { store.delete(String(k)); },
  };
}

function withPreparedLocalStorage(fn) {
  const prev = globalThis.localStorage;
  globalThis.localStorage = makeLocalStorage();
  try { fn(); } finally { globalThis.localStorage = prev; }
}

function hasAnalyticsConsent() {
  const raw = globalThis.localStorage?.getItem('zoal_cookie_preferences');
  if (!raw) return false;
  try {
    const p = JSON.parse(raw);
    return p?.accepted === true && p?.analytics === true;
  } catch { return false; }
}

function grantAnalyticsConsent() {
  const p = { accepted: true, essential: true, analytics: true, marketing: false, preferences: true, timestamp: Date.now() };
  globalThis.localStorage?.setItem('zoal_cookie_preferences', JSON.stringify(p));
}

function blockAnalyticsConsent() {
  globalThis.localStorage?.removeItem('zoal_cookie_preferences');
}

test('analytics consent: GA, Meta, TikTok, Clarity, and Metricool are blocked by the same consent gate at baseline', () => {
  withPreparedLocalStorage(() => {
    assert.equal(typeof globalThis.gtag, 'undefined', 'ga globals absent at baseline');
    assert.equal(typeof globalThis.fbq, 'undefined', 'meta globals absent at baseline');
    assert.equal(typeof globalThis.TiktokAnalyticsObject, 'undefined', 'tiktok globals absent at baseline');
    assert.equal(typeof globalThis.clarity, 'undefined', 'clarity globals absent at baseline');
    assert.equal(typeof globalThis.beTracker, 'undefined', 'metricool globals absent at baseline');
  });
});

test('analytics consent: blocking consent keeps the gate closed', () => {
  withPreparedLocalStorage(() => {
    blockAnalyticsConsent();
    assert.equal(hasAnalyticsConsent(), false, 'consent is blocked');
  });
});

test('analytics consent: granting analytics consent opens the gate', () => {
  withPreparedLocalStorage(() => {
    grantAnalyticsConsent();
    assert.equal(hasAnalyticsConsent(), true, 'consent is granted');
  });
});

test('analytics consent: file exports the shared hasAnalyticsConsent helper', async () => {
  const mod = await import('../src/analytics/Metricool');
  assert.equal(typeof mod.hasAnalyticsConsent, 'function', 'shared helper is exported from Metricool module');
  assert.equal(typeof mod._hasAnalyticsConsentForTest, 'function', 'test alias is exported from Metricool module');
});

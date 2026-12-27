import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { BRANDING } from '../src/constants.ts';
import {
  resolveBrandingLogo,
  resolveBrandingFavicon,
  resolveSocialImage
} from '../src/lib/branding.ts';
import { sanitizeSettingsForClient } from '../src/components/BrandingContext.tsx';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const publicAsset = (urlPath) => path.join(ROOT, 'public', urlPath.replace(/^\//, ''));

process.env.DATABASE_URL = '';
const { injectServerSEO } = await import('../backend/seo.ts');

const HOST = 'www.alzoal.sa';

function request(urlPath) {
  return {
    path: urlPath,
    query: {},
    get(name) {
      return String(name).toLowerCase() === 'host' ? HOST : undefined;
    }
  };
}

test('canonical branding assets exist with the expected image formats', () => {
  const pngAssets = [BRANDING.LOGO, BRANDING.FAVICON, BRANDING.LOGO_LIGHT, BRANDING.APPLE_TOUCH_ICON];
  for (const asset of pngAssets) {
    const file = publicAsset(asset);
    assert.ok(fs.existsSync(file), `${asset} should exist`);
    const header = fs.readFileSync(file).subarray(0, 8);
    assert.deepEqual([...header], [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a], `${asset} should be a PNG`);
  }
  const ogHeader = fs.readFileSync(publicAsset(BRANDING.SOCIAL_IMAGE)).subarray(0, 3);
  assert.deepEqual([...ogHeader], [0xff, 0xd8, 0xff], `${BRANDING.SOCIAL_IMAGE} should be a JPEG`);
});

test('logo resolver maps old defaults to the bright crest and preserves custom URLs', () => {
  assert.equal(resolveBrandingLogo('/images/branding/zoallogo.jpg'), BRANDING.LOGO);
  assert.equal(resolveBrandingLogo('/images/branding/zoallogo-transparent.png'), BRANDING.LOGO);
  assert.equal(resolveBrandingLogo('/images/branding/zoal%20logo.4.jpeg'), BRANDING.LOGO);
  assert.equal(resolveBrandingLogo(''), BRANDING.LOGO);
  assert.equal(resolveBrandingLogo(BRANDING.FAVICON), BRANDING.FAVICON);
  assert.equal(resolveBrandingLogo('/uploads/custom-brand/zoal-logo.png'), '/uploads/custom-brand/zoal-logo.png');
  assert.equal(resolveBrandingLogo('https://cdn.example.com/brand/logo.svg'), 'https://cdn.example.com/brand/logo.svg');
});

test('favicon and social resolvers keep approved assets and map old defaults', () => {
  assert.equal(resolveBrandingFavicon(BRANDING.FAVICON), BRANDING.FAVICON);
  assert.equal(resolveBrandingFavicon('/images/branding/zoallogo.jpg'), BRANDING.FAVICON);
  assert.equal(resolveBrandingFavicon(BRANDING.LOGO), BRANDING.FAVICON);
  assert.equal(resolveBrandingFavicon('https://cdn.example.com/favicon.png'), 'https://cdn.example.com/favicon.png');

  assert.equal(resolveSocialImage(BRANDING.LOGO), BRANDING.SOCIAL_IMAGE);
  assert.equal(resolveSocialImage('/images/branding/zoallogo.jpg'), BRANDING.SOCIAL_IMAGE);
  assert.equal(resolveSocialImage(BRANDING.SOCIAL_IMAGE), BRANDING.SOCIAL_IMAGE);
  assert.equal(resolveSocialImage('https://cdn.example.com/custom-share.png'), 'https://cdn.example.com/custom-share.png');
});

test('client settings sanitizer repairs stored legacy values without overwriting custom branding', () => {
  const repaired = sanitizeSettingsForClient({
    businessLogo: '/images/branding/zoallogo-transparent.png',
    favicon: '/images/branding/zoallogo.jpg'
  });
  assert.equal(repaired.businessLogo, BRANDING.LOGO);
  assert.equal(repaired.favicon, BRANDING.FAVICON);

  const custom = sanitizeSettingsForClient({
    businessLogo: 'https://cdn.example.com/custom/logo.svg',
    favicon: 'https://cdn.example.com/custom/icon.png'
  });
  assert.equal(custom.businessLogo, 'https://cdn.example.com/custom/logo.svg');
  assert.equal(custom.favicon, 'https://cdn.example.com/custom/icon.png');
});

test('server-rendered metadata uses the bright crest, favicon PNG and dark OG image', async () => {
  const template = '<!doctype html><html><head><title>Old</title><link rel="icon" href="/images/branding/zoallogo.jpg" /></head><body>ok</body></html>';
  const { html, status } = await injectServerSEO(template, request('/'));
  assert.equal(status, 200);
  assert.match(html, /https:\/\/www\.alzoal\.sa\/images\/branding\/zoallogo-crest\.png/);
  assert.match(html, /https:\/\/www\.alzoal\.sa\/images\/branding\/zoallogo-og\.jpg/);
  assert.match(html, /rel="icon" href="\/images\/branding\/zoallogo-favicon\.png"/);
  assert.match(html, /rel="apple-touch-icon" sizes="180x180" href="\/images\/branding\/zoallogo-apple-touch-icon\.png"/);
  assert.doesNotMatch(html, /zoallogo\.jpg/);
  assert.doesNotMatch(html, /zoallogo-transparent\.png/);
});

import test from 'node:test';
import assert from 'node:assert/strict';
import { getLocalizedProductName } from '../src/lib/productLocalization.ts';

test('Arabic product title prefers title_ar and never falls back to English', () => {
  assert.equal(getLocalizedProductName({ title_ar: 'قهوة زول', name: 'ZOAL Coffee' }, 'ar'), 'قهوة زول');
  assert.equal(getLocalizedProductName({ titleAr: 'عنوان عربي', nameAr: 'اسم عربي', name: 'English' }, 'ar'), 'عنوان عربي');
  assert.equal(getLocalizedProductName({ name_ar: 'اسم عربي', name: 'English' }, 'ar'), 'اسم عربي');
  assert.equal(getLocalizedProductName({ name: 'English only' }, 'ar'), 'الاسم غير متوفر بالعربية');
});

test('English product title uses normalized English aliases', () => {
  assert.equal(getLocalizedProductName({ name_en: 'ZOAL Coffee', name: 'Fallback' }, 'en'), 'ZOAL Coffee');
  assert.equal(getLocalizedProductName({ name: 'Legacy Product' }, 'en'), 'Legacy Product');
});

test('missing product returns a safe localized value', () => {
  assert.equal(getLocalizedProductName(null, 'ar'), 'الاسم غير متوفر بالعربية');
  assert.equal(getLocalizedProductName(null, 'en'), '');
});

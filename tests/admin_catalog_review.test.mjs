import test from 'node:test';
import assert from 'node:assert/strict';
import { needsPriceReview, hasValidPublishPrice } from '../src/lib/catalogPriceReview.ts';

test('0.00 SAR products are flagged for admin price review', () => {
  assert.equal(needsPriceReview({ price: 0, status: 'Draft' }), true);
  assert.equal(needsPriceReview({ price: '0.00', status: 'Published' }), true);
  assert.equal(needsPriceReview({ price: null }), true);
  assert.equal(needsPriceReview({ price: 35, price_needs_review: true }), true);
});

test('products with a positive SAR price do not need price review', () => {
  assert.equal(needsPriceReview({ price: 35, price_needs_review: false }), false);
  assert.equal(needsPriceReview({ price: '35.00' }), false);
  assert.equal(needsPriceReview(null), false);
});

test('publishing requires a price greater than 0.00 SAR', () => {
  assert.equal(hasValidPublishPrice(0), false);
  assert.equal(hasValidPublishPrice('0.00'), false);
  assert.equal(hasValidPublishPrice(''), false);
  assert.equal(hasValidPublishPrice(null), false);
  assert.equal(hasValidPublishPrice(1), true);
  assert.equal(hasValidPublishPrice('35.00'), true);
});

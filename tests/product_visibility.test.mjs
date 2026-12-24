import test from 'node:test';
import assert from 'node:assert/strict';
import {
  isProductStatusActive,
  isProductRowPublic,
  canViewNonPublicProducts
} from '../src/lib/productVisibility.ts';

test('Draft/Hidden/Archived/Scheduled statuses are inactive', () => {
  for (const status of ['Draft', 'draft', 'Hidden', 'Archived', 'Scheduled']) {
    assert.equal(isProductStatusActive(status), false, status);
  }
  for (const status of [undefined, null, '', 'Published']) {
    assert.equal(isProductStatusActive(status), true, String(status));
  }
});

test('public catalog rows exclude Draft, inactive, hidden and unpublished rows', () => {
  assert.equal(isProductRowPublic({ is_active: true, data: { status: 'Published' } }), true);
  assert.equal(isProductRowPublic({ is_active: true, data: {} }), true);
  assert.equal(isProductRowPublic({ is_active: false, data: { status: 'Published' } }), false);
  assert.equal(isProductRowPublic({ is_active: true, data: { status: 'Draft' } }), false);
  assert.equal(isProductRowPublic({ is_active: true, data: { status: 'Published', visibility: 'Hidden' } }), false);
  assert.equal(isProductRowPublic({ is_active: true, data: { status: 'Published', published: false } }), false);
  assert.equal(isProductRowPublic({ is_active: true, data: { status: 'Published', isActive: false } }), false);
});

test('only staff roles can view non-public products', () => {
  for (const role of ['owner', 'admin', 'manager', 'staff']) {
    assert.equal(canViewNonPublicProducts({ role }), true, role);
  }
  assert.equal(canViewNonPublicProducts({ role: 'customer' }), false);
  assert.equal(canViewNonPublicProducts(null), false);
});

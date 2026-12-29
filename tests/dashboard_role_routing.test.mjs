import test from 'node:test';
import assert from 'node:assert/strict';
import { resolveDashboardView } from '../src/lib/dashboardRouting.ts';

test('admin accounts never get the Staff Dashboard on /dashboard or /track-order', () => {
  for (const page of ['dashboard', '/dashboard', 'track', '/track-order']) {
    assert.equal(resolveDashboardView(page, 'admin'), 'customer', `admin ${page}`);
  }
  for (const role of ['owner', 'manager', 'customer']) {
    assert.equal(resolveDashboardView('/dashboard', role), 'customer', `${role} dashboard`);
  }
  assert.equal(resolveDashboardView('/track-order', 'owner'), 'customer');
  assert.equal(resolveDashboardView('/track-order', 'customer'), 'customer');
});

test('staff accounts still get the Staff Dashboard on /dashboard, while tracking stays Track Orders', () => {
  assert.equal(resolveDashboardView('/dashboard', 'staff'), 'admin');
  assert.equal(resolveDashboardView('dashboard', 'Staff'), 'admin');
  assert.equal(resolveDashboardView('/track-order', 'staff'), 'customer');
  assert.equal(resolveDashboardView('track', 'staff'), 'customer');
});

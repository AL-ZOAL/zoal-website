import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

test('stock-notifications: migration file creates the table', () => {
  const sql = readFileSync('migrations/080_create_zoal_stock_notifications.sql', 'utf8');
  assert.match(sql, /CREATE TABLE IF NOT EXISTS zoal_stock_notifications/);
  assert.match(sql, /PRIMARY KEY \(user_id, product_id\)/);
  assert.match(sql, /ENABLE ROW LEVEL SECURITY/);
});

test('stock-notifications: app.ts defines GET/POST/DELETE endpoints', () => {
  const src = readFileSync('app.ts', 'utf8');
  assert.match(src, /app\.get\('\/api\/stock-notifications'/);
  assert.match(src, /app\.post\('\/api\/stock-notifications'/);
  assert.match(src, /app\.delete\('\/api\/stock-notifications\/:productId'/);
  assert.match(src, /authenticateRequest/);
});

test('stock-notifications: endpoints reject unauthenticated requests', async (t) => {
  const base = process.env.TEST_BASE_URL;
  if (!base) { t.skip('TEST_BASE_URL not set'); return; }
  const res = await fetch(`${base}/api/stock-notifications`);
  assert.equal(res.status, 401);
});

test('stock-notifications: subscribe/list/unsubscribe round trip', async (t) => {
  const base = process.env.TEST_BASE_URL;
  const token = process.env.TEST_AUTH_TOKEN;
  if (!base || !token) { t.skip('TEST_BASE_URL/TEST_AUTH_TOKEN not set'); return; }
  const headers = { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' };
  const productId = `test-prod-${Date.now()}`;

  // subscribe
  const post = await fetch(`${base}/api/stock-notifications`, { method: 'POST', headers, body: JSON.stringify({ productId }) });
  assert.equal(post.status, 200);
  const postBody = await post.json();
  assert.equal(postBody.success, true);

  // list
  const get = await fetch(`${base}/api/stock-notifications`, { headers });
  assert.equal(get.status, 200);
  const getBody = await get.json();
  assert.ok(Array.isArray(getBody.productIds));
  assert.ok(getBody.productIds.includes(productId));

  // unsubscribe
  const del = await fetch(`${base}/api/stock-notifications/${encodeURIComponent(productId)}`, { method: 'DELETE', headers });
  assert.equal(del.status, 200);
  const delBody = await del.json();
  assert.equal(delBody.success, true);

  // list again
  const get2 = await fetch(`${base}/api/stock-notifications`, { headers });
  const getBody2 = await get2.json();
  assert.ok(!getBody2.productIds.includes(productId));
});

test('stock-notifications: frontend toggle optimistic update and revert logic', () => {
  // Pure-logic mirror of the toggle in Dashboards.tsx
  function toggle(ids, productId, apiOk) {
    const isSubscribed = ids.includes(productId);
    let next = isSubscribed ? ids.filter((id) => id !== productId) : [...ids, productId];
    if (!apiOk) {
      // revert
      next = isSubscribed ? [...next, productId] : next.filter((id) => id !== productId);
    }
    return next;
  }
  const start = [];
  const afterSub = toggle(start, 'p1', true);
  assert.deepEqual(afterSub, ['p1']);
  const afterFail = toggle(['p1'], 'p1', false);
  assert.deepEqual(afterFail, ['p1']); // reverted: stays subscribed
  const afterUnsub = toggle(['p1'], 'p1', true);
  assert.deepEqual(afterUnsub, []);
});
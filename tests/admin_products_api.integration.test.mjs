import test from 'node:test';
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import net from 'node:net';
import { fileURLToPath } from 'node:url';
import {
  analyzeAdminCatalog,
  getAdminAccessToken,
  hasAdminVerificationCredentials
} from '../scripts/verify-admin-products.ts';

const ROOT = fileURLToPath(new URL('..', import.meta.url));

function getFreePort() {
  return new Promise((resolve, reject) => {
    const server = net.createServer();
    server.on('error', reject);
    server.listen(0, '127.0.0.1', () => {
      const { port } = server.address();
      server.close(() => resolve(port));
    });
  });
}

async function waitForServer(baseUrl, child, logs) {
  const deadline = Date.now() + 30000;
  while (Date.now() < deadline) {
    if (child.exitCode !== null) {
      throw new Error(`Server exited early with code ${child.exitCode}\n${logs.join('')}`);
    }
    try {
      const res = await fetch(`${baseUrl}/api/products?limit=1`);
      if (res.ok) return;
    } catch {
      // Server is still starting.
    }
    await new Promise((resolve) => setTimeout(resolve, 200));
  }
  throw new Error(`Server did not start in time\n${logs.join('')}`);
}

const missingCredentials = !hasAdminVerificationCredentials();

test(
  'authenticated admin /api/products returns one canonical bilingual card per product with merged galleries',
  { skip: missingCredentials ? 'Missing Supabase credentials for live admin verification' : false },
  async () => {
    const port = await getFreePort();
    const logs = [];
    const child = spawn(process.execPath, ['--import', 'tsx', 'app.ts'], {
      cwd: ROOT,
      env: {
        ...process.env,
        NODE_ENV: 'development',
        PORT: String(port),
        DATABASE_URL: '',
        DISABLE_HMR: 'true',
        SUPABASE_SERVICE_ROLE_KEY: process.env.SUPABASE_SERVICE_ROLE_KEY || process.env.supabase_service_role || '',
        SUPABASE_URL: process.env.SUPABASE_URL || process.env.NEXT_PUBLIC_SUPABASE_URL || '',
        SUPABASE_ANON_KEY: process.env.SUPABASE_ANON_KEY || process.env.supabase_anon_key || ''
      },
      stdio: ['ignore', 'pipe', 'pipe']
    });
    child.stdout.on('data', (chunk) => logs.push(String(chunk)));
    child.stderr.on('data', (chunk) => logs.push(String(chunk)));

    const baseUrl = `http://127.0.0.1:${port}`;
    try {
      await waitForServer(baseUrl, child, logs);
      const token = await getAdminAccessToken();

      const adminRes = await fetch(`${baseUrl}/api/products?limit=1000&offset=0`, {
        headers: { Authorization: `Bearer ${token}` }
      });
      const adminPayload = await adminRes.json();
      const publicRes = await fetch(`${baseUrl}/api/products?limit=1000&offset=0`);
      const publicPayload = await publicRes.json();

      assert.equal(adminRes.status, 200, 'admin API status');
      assert.equal(publicRes.status, 200, 'public API status');
      assert.ok(Array.isArray(adminPayload.products), 'admin API products must be an array');

      const analysis = analyzeAdminCatalog(adminPayload);
      const publicCount = Array.isArray(publicPayload.products) ? publicPayload.products.length : 0;

      assert.ok(analysis.total > publicCount, 'admin request must include non-public Draft and review cards');
      assert.equal(analysis.checks.pagination_total_matches_count, true, 'pagination total must match returned cards');
      assert.deepEqual(analysis.duplicate_ids, [], 'canonical product ids must be unique');
      assert.deepEqual(analysis.bilingual_missing_ids, [], 'every admin card must have bilingual names, titles and descriptions');
      assert.equal(analysis.checks.canonical_names_use_english_field, true, 'canonical name must match nameEn when present');

      assert.equal(analysis.checks.p060_merged_card.present, true, 'P060 merged card must be present');
      assert.equal(analysis.checks.p060_merged_card.name, 'Gold Bow Square-Toe Sandals');
      assert.ok(analysis.checks.p060_merged_card.images >= 16, 'P060 must keep its merged gallery');
      assert.ok(analysis.checks.p060_merged_card.merged_ids >= 1, 'P060 must record merged source rows');

      assert.equal(analysis.checks.p016_split_cards_kept.both_present, true, 'P016A and P016B must both be present');
      assert.equal(analysis.checks.p016_split_cards_kept.separate_galleries, true, 'P016 split cards must keep separate clean galleries');
      assert.deepEqual(analysis.checks.p016_split_cards_kept.p016a, { name: 'Civic Lemon Cream 40 g', images: 1 });
      assert.deepEqual(analysis.checks.p016_split_cards_kept.p016b, { name: 'Civic Cream 40 g', images: 1 });

      assert.deepEqual(analysis.checks.p011_manifest_card, {
        present: true,
        name: 'Kalea Exfoliating Soap Box',
        name_ar: 'صابون كاليا المقشر في علبة',
        images: 1,
        friendly_id: 'zoal-draft-20261224-19'
      }, 'P011 must come from the manifest with its bilingual copy and one photo');

      assert.equal(analysis.checks.merged_gallery_present, true, 'merged gallery data must be present');
      assert.equal(analysis.checks.hidden_review_cards.count, 6, 'hidden review cards must still reach admin');
      assert.deepEqual(analysis.hidden_review_groups, ['P008', 'P036', 'P102', 'P103', 'P104', 'P105']);
    } finally {
      if (child.exitCode === null) {
        child.kill('SIGTERM');
        await new Promise((resolve) => {
          const timer = setTimeout(() => {
            child.kill('SIGKILL');
            resolve();
          }, 3000);
          timer.unref?.();
          child.once('exit', () => {
            clearTimeout(timer);
            resolve();
          });
        });
      }
    }
  }
);

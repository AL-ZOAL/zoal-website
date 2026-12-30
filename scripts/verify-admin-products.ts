/**
 * Live admin catalog verification. Uses a real Supabase admin session and
 * requests GET /api/products from a running server.
 *
 * Run: npx tsx scripts/verify-admin-products.ts [baseUrl]
 * Needs SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY (or lowercase env aliases).
 *
 * This script is the opt-in live check only. It is intentionally NOT part of
 * the default `npm test` run.
 */
import { createClient } from '@supabase/supabase-js';

type AnyProduct = Record<string, any>;

function envValue(...names: string[]): string {
  for (const name of names) {
    const value = process.env[name];
    if (value && value.trim()) return value.trim();
  }
  return '';
}

export function hasAdminVerificationCredentials(): boolean {
  return !!(envValue('SUPABASE_URL', 'NEXT_PUBLIC_SUPABASE_URL') && envValue('SUPABASE_SERVICE_ROLE_KEY', 'supabase_service_role'));
}

export async function getAdminAccessToken(): Promise<string> {
  const url = envValue('SUPABASE_URL', 'NEXT_PUBLIC_SUPABASE_URL').replace(/\/$/, '');
  const serviceKey = envValue('SUPABASE_SERVICE_ROLE_KEY', 'supabase_service_role');
  const anonKey = envValue('SUPABASE_ANON_KEY', 'supabase_anon_key', 'NEXT_PUBLIC_SUPABASE_ANON_KEY');
  if (!url || !serviceKey || !anonKey) throw new Error('Missing Supabase credentials for admin verification.');

  const service = createClient(url, serviceKey, { auth: { persistSession: false, autoRefreshToken: false } });
  const anon = createClient(url, anonKey, { auth: { persistSession: false, autoRefreshToken: false } });

  const { data: staffProfiles, error: profileError } = await service
    .from('zoal_users')
    .select('id,email,role')
    .in('role', ['admin', 'owner'])
    .limit(20);
  if (profileError) throw new Error(`Could not read staff profiles: ${profileError.message}`);

  const { data: authUsers, error: authError } = await service.auth.admin.listUsers();
  if (authError) throw new Error(`Could not list auth users: ${authError.message}`);

  const candidates = (staffProfiles || []).map((profile: any) => {
    const authUser = (authUsers?.users || []).find((user: any) =>
      user.id === profile.id || String(user.email || '').toLowerCase() === String(profile.email || '').toLowerCase()
    );
    return { profile, authUser };
  }).filter((entry: any) => entry.authUser?.email);

  const admin = candidates.find((entry: any) => String(entry.profile.role).toLowerCase() === 'admin') || candidates[0];
  if (!admin) throw new Error('No admin auth user found for verification.');

  const { data: linkData, error: linkError } = await service.auth.admin.generateLink({
    type: 'magiclink',
    email: admin.authUser.email
  });
  if (linkError) throw new Error(`Could not generate admin sign-in link: ${linkError.message}`);

  const tokenHash = linkData?.properties?.hashed_token;
  if (!tokenHash) throw new Error('Admin sign-in link did not include a token hash.');

  const { data: otpData, error: otpError } = await anon.auth.verifyOtp({
    type: 'magiclink',
    token_hash: tokenHash
  });
  const accessToken = otpData?.session?.access_token;
  if (otpError || !accessToken) throw new Error(`Could not verify admin sign-in token: ${otpError?.message || 'no session'}`);
  return accessToken;
}

export function analyzeAdminCatalog(payload: any) {
  const products: AnyProduct[] = Array.isArray(payload?.products) ? payload.products : [];
  const ids = products.map((product) => String(product.id));
  const duplicateIds = ids.filter((id, index) => ids.indexOf(id) !== index);
  const byGroup = new Map<string, AnyProduct[]>();
  for (const product of products) {
    const groupId = String(product.group_id || product.product_group_id || '').trim().toUpperCase();
    if (!groupId) continue;
    const list = byGroup.get(groupId) || [];
    list.push(product);
    byGroup.set(groupId, list);
  }
  const p060 = products.find((product) => String(product.group_id || product.product_group_id || '').toUpperCase() === 'P060');
  const p016a = products.find((product) => String(product.group_id || '').toUpperCase() === 'P016A');
  const p016b = products.find((product) => String(product.group_id || '').toUpperCase() === 'P016B');
  const p011 = products.find((product) => String(product.group_id || product.product_group_id || '').toUpperCase() === 'P011');
  const hiddenReview = products.filter((product) => product.hidden_until_review || product.review_status === 'hidden_until_review');

  const bilingualMissing = products.filter((product) => {
    const nameEn = String(product.nameEn || product.name_en || product.name || '').trim();
    const nameAr = String(product.nameAr || product.name_ar || '').trim();
    const titleEn = String(product.title_en || product.titleEn || product.seo_title_en || '').trim();
    const titleAr = String(product.title_ar || product.titleAr || product.seo_title_ar || '').trim();
    const descriptionEn = String(product.description_en || product.description || '').trim();
    const descriptionAr = String(product.description_ar || product.descriptionAr || '').trim();
    if (!(nameEn && nameAr && titleEn && titleAr && descriptionEn && descriptionAr)) return true;
    // A localized English name must not keep the old Arabic name paired with the Arabic title.
    const englishNameDiffersFromTitle = nameEn.toLowerCase() !== titleEn.toLowerCase();
    const arabicNameMatchesTitle = nameAr === titleAr;
    return englishNameDiffersFromTitle && arabicNameMatchesTitle;
  }).map((product) => product.id);

  const mergedCards = products.filter((product) => Array.isArray(product.merged_product_ids) && product.merged_product_ids.length > 0);
  const multiImageCards = products.filter((product) => (Array.isArray(product.images) ? product.images.length : 0) > 1);
  const zeroPriceCards = products.filter((product) => product.price_needs_review === true || !(Number(product.price) > 0));

  const checks = {
    status_payload_ok: Array.isArray(payload?.products),
    canonical_names_use_english_field: products.every((product) => !!product.name && (!product.nameEn || product.name === product.nameEn)),
    pagination_total_matches_count: Number(payload?.pagination?.total) === products.length,
    ids_unique: duplicateIds.length === 0,
    bilingual_copy_complete: bilingualMissing.length === 0,
    merged_gallery_present: mergedCards.length > 0 && (p060?.images?.length || 0) > 1,
    p060_merged_card: {
      present: !!p060,
      name: p060?.name || null,
      name_ar: p060?.nameAr || p060?.name_ar || null,
      images: p060?.images?.length || 0,
      merged_ids: p060?.merged_product_ids?.length || 0
    },
    p016_split_cards_kept: {
      p016a: p016a ? { name: p016a.name, images: p016a.images?.length || 0 } : null,
      p016b: p016b ? { name: p016b.name, images: p016b.images?.length || 0 } : null,
      both_present: !!p016a && !!p016b,
      separate_galleries: !!p016a && !!p016b && (p016a.images || []).length <= 1 && (p016b.images || []).length <= 1
    },
    p011_manifest_card: {
      present: !!p011,
      name: p011?.name || null,
      name_ar: p011?.nameAr || p011?.name_ar || null,
      images: p011?.images?.length || 0,
      friendly_id: p011?.friendly_id || null
    },
    hidden_review_cards: {
      count: hiddenReview.length,
      group_ids: hiddenReview.map((product) => product.group_id || product.product_group_id).filter(Boolean).sort()
    },
    zero_price_cards: zeroPriceCards.length,
    merged_cards: mergedCards.length,
    multi_image_cards: multiImageCards.length
  };

  return {
    status_payload_ok: checks.status_payload_ok,
    total: Number(payload?.pagination?.total) || 0,
    count: products.length,
    duplicate_ids: duplicateIds,
    bilingual_missing_ids: bilingualMissing,
    zero_price_cards: zeroPriceCards.length,
    merged_cards: mergedCards.length,
    multi_image_cards: multiImageCards.length,
    hidden_review_groups: checks.hidden_review_cards.group_ids,
    checks
  };
}

async function main() {
  const baseUrl = (process.argv[2] || 'http://localhost:3000').replace(/\/$/, '');
  if (!hasAdminVerificationCredentials()) {
    throw new Error('SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY are required for live admin verification.');
  }

  const token = await getAdminAccessToken();
  const adminRes = await fetch(`${baseUrl}/api/products?limit=1000&offset=0`, {
    headers: { Authorization: `Bearer ${token}` }
  });
  const adminPayload = await adminRes.json();
  const publicRes = await fetch(`${baseUrl}/api/products?limit=1000&offset=0`);
  const publicPayload = await publicRes.json();
  const analysis = analyzeAdminCatalog(adminPayload);

  const report = {
    base_url: baseUrl,
    authenticated_admin: {
      http_status: adminRes.status,
      ...analysis
    },
    public_unauthenticated: {
      http_status: publicRes.status,
      count: Array.isArray(publicPayload?.products) ? publicPayload.products.length : 0,
      total: Number(publicPayload?.pagination?.total) || 0
    }
  };

  const { checks, ...summary } = report.authenticated_admin;
  const allValid =
    adminRes.status === 200 &&
    publicRes.status === 200 &&
    summary.total > report.public_unauthenticated.total &&
    checks.status_payload_ok &&
    checks.pagination_total_matches_count &&
    checks.ids_unique &&
    checks.bilingual_copy_complete &&
    checks.merged_gallery_present &&
    checks.p060_merged_card.present &&
    checks.p016_split_cards_kept.both_present &&
    checks.p016_split_cards_kept.separate_galleries &&
    checks.p011_manifest_card.present &&
    checks.p011_manifest_card.name === 'Kalea Exfoliating Soap Box' &&
    checks.p011_manifest_card.images === 1 &&
    checks.hidden_review_cards.count > 0;

  console.log(JSON.stringify({ ...report, all_valid: allValid }, null, 2));
  if (!allValid) process.exitCode = 1;
}

if (import.meta.url === `file://${process.argv[1]}`) {
  main().catch((error) => {
    console.error(error?.message || error);
    process.exit(1);
  });
}

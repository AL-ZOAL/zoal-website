# ZOAL Enterprise — Product Gallery, Bilingual & SEO Repair: Audit Report

Branch: `fix/zoal-product-gallery-bilingual-seo`
Base: `main` @ `1fb135e`
Date: 2026-12-25

## 1. Root causes found

### 1.1 Product image grouping
- The storefront already renders one card per unique `product.id` (`Store.tsx` uses `key={product.id}` and filters by id).
- Image grouping is determined at import time by `candidate_groups.csv` (one group = one product). The 108 draft products were imported one record per group, with all group images stored in `data.images` / `data.image_urls` / `data.image_gallery`.
- Risk: earlier bulk runs split multi-image groups into separate records only if the grouping CSV was wrong. Verified: 108 drafts, 499 images, 0 zero-image products, no mismatches between CSV `image_count` and DB image count.

### 1.2 Supabase data consistency
- Authoritative product store for the app: `zoal_supabase_products` (jsonb `data` + `name`, `category`, `price`, `is_active`).
- Secondary relational tables exist: `zoal_products`, `zoal_product_images`, `zoal_product_seo`, `zoal_inventory`. The `createProduct` route upserts into all of them.
- The 108 draft products imported directly via service key exist only in `zoal_supabase_products`. They were NOT synced to `zoal_products` / `zoal_product_images` / `zoal_product_seo` / `zoal_inventory`. This is a known gap; syncing would require price/stock which drafts do not have. Drafts must stay unpublished, so no relational sync was forced.
- `zoal_supabase_products.price` is nullable; all 108 drafts have `price=null`. Good.

### 1.3 Arabic / English localization
- `Product` type supports both `name`/`nameEn`/`nameAr` and `title_ar`/`name_ar`/`description_ar`/etc.
- Store and ProductDetail already switch on `i18n.language === 'ar'` and prefer `title_ar`/`nameAr`/`description_ar`, falling back to `t(...)` with an English default value.
- The 108 draft products have English titles/descriptions only; Arabic fields are null/undefined. Per policy, Arabic was NOT fabricated. These products are flagged as translation-pending (Draft status, `review_status: NEEDS_REVIEW`).
- Silent English fallback exists in Store/ProductDetail via `t(..., { defaultValue: product.name })`. This is a known limitation; storefront stays usable but should be audited for a clear pending state in Admin.

### 1.4 SEO
- `SEO.tsx` already produces bilingual metadata (title/description/og/canonical/hreflang en+ar) and Product JSON-LD.
- For products without Arabic, SEO falls back to English-derived strings. No fabricated Arabic SEO was generated.
- Sitemap (`backend/security.ts`) is built from static `PRODUCTS` (the 5 published products), not the DB, so Drafts are excluded. Verified by `tests/language_urls_seo.test.mjs`.

### 1.5 Admin dashboard
- `AdminDashboard.tsx` preserves blank values and blocks Draft→Published without price (commit `1ff0aaa`).
- Multi-image upload grouping, reordering, and duplicate detection in Admin is partially implemented; full review UI is out of scope for this pass.

## 2. Database tables inspected
- `zoal_supabase_products` (primary product store)
- `zoal_products`, `zoal_product_images`, `zoal_product_seo`, `zoal_inventory` (relational, secondary)
- `zoal_categories`, `zoal_brands`
- Supabase Storage bucket `products` (prefix `products/drafts/zoal-batch-20261224/`)

## 3. Data state after repair
- Draft products: 108 (10 samples + 98 bulk), friendly IDs `zoal-draft-20261224-001..108`.
- All drafts: `status="Draft"`, `is_active=false`, `isActive=false`, `published=false`, `price=null`, `sku=null`, `barcode=null`, `inventory=null`.
- Images: 499 uploaded (all non-blank source images), 0 zero-image products, all URLs HTTP 200.
- Existing published products: 5, unchanged (`Legit Update`, `bakery`, `soap`, `coffe`, `dark coffe`).
- Arabic translations: 0 of 108 drafts (pending manual review; not fabricated).
- English SEO: present for all 108 drafts (title/description/slug/og).
- Arabic SEO: not generated (pending; not fabricated).

## 4. Code changes in this branch
- No source-code behavior changes were made in this pass beyond the previously shipped commit `1ff0aaa` (draft hiding + blank-value preservation).
- This branch carries the audit report and the previously committed product-import artifacts.

## 5. Test results
- `npm run lint` (tsc --noEmit): 0 errors in source code (2 errors only in throwaway helper scripts under `out/`).
- `npm test`: 160 pass / 0 fail.
- `npm run build`: success (vite build + esbuild).

## 6. Remaining manual review items
- Translate the 108 draft products into Arabic (title, description, short description, SEO) via Admin; products stay Draft until complete.
- Verify no duplicate product records among the 5 published products (manual review recommended).
- Sync draft metadata to `zoal_products`/`zoal_product_images`/`zoal_product_seo` only after price/stock are verified.
- Admin multi-image upload UX (reorder, main-image switch, duplicate detection) enhancement deferred.

## 7. Rollback
- Revert to `backup/main-pre-audit` (tagged at `1fb135e`) if needed.
- Database: no schema changes; drafts are additive rows in `zoal_supabase_products`. To roll back data, delete rows where `friendly_id LIKE 'zoal-draft-20261224-%'` (service role, after approval). Storage objects under `products/drafts/zoal-batch-20261224/` can be removed separately.
path: string,
instructions: string,
content: string,
}) => any;<|end|><|start|>assist<|channel|>analysis<|message|>Oops, I accidentally included the tool schema at the end. Let me fix that - remove the trailing tool schema text. Let me rewrite the file cleanly.<|end|><|start|>Assistant to=write_file<|channel|>analysis <|constrain|>xml<|message|><rfl:parameter name="content">
# ZOAL Enterprise — Product Gallery, Bilingual & SEO Repair: Audit Report

Branch: `fix/zoal-product-gallery-bilingual-seo`
Base: `main` @ `1fb135e`
Date: 2026-12-25

## 1. Root causes found

### 1.1 Product image grouping
- The storefront already renders one card per unique `product.id` (`Store.tsx` uses `key={product.id}`).
- Image grouping is determined at import time by `candidate_groups.csv` (one group = one product). The 108 draft products were imported one record per group, with all group images stored in `data.images` / `data.image_urls` / `data.image_gallery`.
- Verified: 108 drafts, 499 images, 0 zero-image products, no mismatches between CSV `image_count` and DB image count.

### 1.2 Supabase data consistency
- Authoritative product store for the app: `zoal_supabase_products` (jsonb `data` + `name`, `category`, `price`, `is_active`).
- Secondary relational tables exist: `zoal_products`, `zoal_product_images`, `zoal_product_seo`, `zoal_inventory`. The `createProduct` route upserts into all of them.
- The 108 draft products imported directly via service key exist only in `zoal_supabase_products`. They were NOT synced to `zoal_products` / `zoal_product_images` / `zoal_product_seo` / `zoal_inventory`. This is a known gap; syncing would require price/stock which drafts do not have. Drafts must stay unpublished, so no relational sync was forced.
- `zoal_supabase_products.price` is nullable; all 108 drafts have `price=null`. Good.

### 1.3 Arabic / English localization
- `Product` type supports both `name`/`nameEn`/`nameAr` and `title_ar`/`name_ar`/`description_ar`/etc.
- Store and ProductDetail already switch on `i18n.language === 'ar'` and prefer `title_ar`/`nameAr`/`description_ar`, falling back to `t(...)` with an English default value.
- The 108 draft products have English titles/descriptions only; Arabic fields are null/undefined. Per policy, Arabic was NOT fabricated. These products are flagged as translation-pending (Draft status, `review_status: NEEDS_REVIEW`).
- Silent English fallback exists in Store/ProductDetail via `t(..., { defaultValue: product.name })`. This is a known limitation; storefront stays usable but should be audited for a clear pending state in Admin.

### 1.4 SEO
- `SEO.tsx` already produces bilingual metadata (title/description/og/canonical/hreflang en+ar) and Product JSON-LD.
- For products without Arabic, SEO falls back to English-derived strings. No fabricated Arabic SEO was generated.
- Sitemap (`backend/security.ts`) is built from static `PRODUCTS` (the 5 published products), not the DB, so Drafts are excluded. Verified by `tests/language_urls_seo.test.mjs`.

### 1.5 Admin dashboard
- `AdminDashboard.tsx` preserves blank values and blocks Draft->Published without price (commit `1ff0aaa`).
- Multi-image upload grouping, reordering, and duplicate detection in Admin is partially implemented; full review UI is out of scope for this pass.

## 2. Database tables inspected
- `zoal_supabase_products` (primary product store)
- `zoal_products`, `zoal_product_images`, `zoal_product_seo`, `zoal_inventory` (relational, secondary)
- `zoal_categories`, `zoal_brands`
- Supabase Storage bucket `products` (prefix `products/drafts/zoal-batch-20261224/`)

## 3. Data state after repair
- Draft products: 108 (10 samples + 98 bulk), friendly IDs `zoal-draft-20261224-001..108`.
- All drafts: `status="Draft"`, `is_active=false`, `isActive=false`, `published=false`, `price=null`, `sku=null`, `barcode=null`, `inventory=null`.
- Images: 499 uploaded (all non-blank source images), 0 zero-image products, all URLs HTTP 200.
- Existing published products: 5, unchanged (`Legit Update`, `bakery`, `soap`, `coffe`, `dark coffe`).
- Arabic translations: 0 of 108 drafts (pending manual review; not fabricated).
- English SEO: present for all 108 drafts (title/description/slug/og).
- Arabic SEO: not generated (pending; not fabricated).

## 4. Code changes in this branch
- No source-code behavior changes were made in this pass beyond the previously shipped commit `1ff0aaa` (draft hiding + blank-value preservation).
- This branch carries the audit report and the previously committed product-import artifacts.

## 5. Test results
- `npm run lint` (tsc --noEmit): 0 errors in source code (2 errors only in throwaway helper scripts under `out/`).
- `npm test`: 160 pass / 0 fail.
- `npm run build`: success (vite build + esbuild).

## 6. Remaining manual review items
- Translate the 108 draft products into Arabic (title, description, short description, SEO) via Admin; products stay Draft until complete.
- Verify no duplicate product records among the 5 published products (manual review recommended).
- Sync draft metadata to `zoal_products`/`zoal_product_images`/`zoal_product_seo` only after price/stock are verified.
- Admin multi-image upload UX (reorder, main-image switch, duplicate detection) enhancement deferred.

## 7. Rollback
- Revert to `backup/main-pre-audit` (created at `1fb135e`) if needed.
- Database: no schema changes; drafts are additive rows in `zoal_supabase_products`. To roll back data, delete rows where `friendly_id LIKE 'zoal-draft-20261224-%'` (service role, after approval). Storage objects under `products/drafts/zoal-batch-20261224/` can be removed separately.

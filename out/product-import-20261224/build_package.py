#!/usr/bin/env python3
"""Assemble the offline ZOAL draft-import package from the reviewed data files."""
import csv, json, os, sys

ROOT = os.path.dirname(__file__)
ZIP_NAME = 'IMG_20260614_214746.zip'
ZIP_PATH = '.cloud-attachments/6b18054690cc343980e61c7dac6468efad1664550caa23d4735c7734b8b01774.zip'
ZIP_SHA = '6b18054690cc343980e61c7dac6468efad1664550caa23d4735c7734b8b01774'

with open(os.path.join(ROOT, 'image_optimization_manifest.csv'), newline='', encoding='utf-8') as fh:
    manifest = {int(r['index']): r for r in csv.DictReader(fh)}
files_sorted = [manifest[i]['filename'] for i in sorted(manifest)]

def load_json(name):
    with open(os.path.join(ROOT, name), encoding='utf-8') as fh:
        return json.load(fh)

samples = []
for fname in sorted(f for f in os.listdir(ROOT) if f.startswith('samples_data_') and f.endswith('.json')):
    samples.extend(load_json(fname))
groups = []
for fname in sorted(f for f in os.listdir(ROOT) if f.startswith('candidate_groups_') and f.endswith('.json')):
    groups.extend(load_json(fname))

# Validate candidate groups cover every image exactly once.
seen = []
for g in groups:
    g['indices'] = list(range(g['start'], g['end'] + 1)) if 'start' in g else g['indices']
    seen.extend(g['indices'])
assert sorted(seen) == list(range(500)), f'Group coverage mismatch: {len(seen)} entries'

# Build candidate-group CSV.
with open(os.path.join(ROOT, 'candidate_groups.csv'), 'w', newline='', encoding='utf-8') as fh:
    wr = csv.writer(fh)
    wr.writerow(['group_id', 'image_count', 'first_index', 'last_index', 'image_files', 'proposed_title', 'existing_category', 'confidence', 'sample_id', 'review_notes'])
    for g in groups:
        inds = g['indices']
        wr.writerow([g['group_id'], len(inds), inds[0], inds[-1], ' '.join(files_sorted[i] for i in inds),
                     g['title'], g.get('category', ''), g['confidence'], g.get('sample_id', ''), g.get('notes', '')])

# Enrich sample products.
for p in samples:
    inds = p['image_indices']
    assert len(inds) == len(set(inds)), f"duplicate index in {p['sample_id']}"
    assert all(0 <= i < 500 for i in inds)
    ordered = p.get('image_order') or inds
    assert sorted(ordered) == sorted(inds), f"image_order mismatch in {p['sample_id']}"
    image_entries = []
    for pos, i in enumerate(ordered):
        m = manifest[i]
        image_entries.append({
            'order': pos + 1,
            'role': 'main' if pos == 0 else 'gallery',
            'source_index': i,
            'source_filename': m['filename'],
            'optimized_local_path': m['optimized_path'],
            'original_width': int(m['original_width']),
            'original_height': int(m['original_height']),
            'original_kb': float(m['original_kb']),
            'optimized_width': int(m['optimized_width']),
            'optimized_height': int(m['optimized_height']),
            'optimized_kb': float(m['optimized_kb']),
            'reduction_pct': float(m['reduction_pct']),
            'optimized_format': m['optimized_format'],
            # Staging URLs only after explicit approval and upload:
            'storage_path_pending': f"products/drafts/zoal-batch-20261224/{p['seoSlug']}/{m['filename']}",
            'public_url_pending': None,
        })
    local_paths = [e['optimized_local_path'] for e in image_entries]
    p['images'] = local_paths
    p['image_urls'] = local_paths
    p['image'] = local_paths[0]
    p['image_url'] = local_paths[0]
    p['imageUrl'] = local_paths[0]
    p['thumbnail'] = local_paths[0]
    p['seoOpenGraphImage'] = local_paths[0]
    p['image_gallery'] = image_entries
    p['image_url_state'] = 'LOCAL_OPTIMIZED_PATHS_ONLY_PENDING_UPLOAD'
    p['image_metrics'] = {
        'image_count': len(ordered),
        'original_total_kb': round(sum(e['original_kb'] for e in image_entries), 1),
        'optimized_total_kb': round(sum(e['optimized_kb'] for e in image_entries), 1),
        'reduction_pct': round((1 - sum(e['optimized_kb'] for e in image_entries) / sum(e['original_kb'] for e in image_entries)) * 100, 2),
        'main_image_original_kb': image_entries[0]['original_kb'],
        'main_image_optimized_kb': image_entries[0]['optimized_kb'],
    }
    # Required / non-negotiable safety state for the offline package.
    p['status'] = 'Draft'
    p['isActive'] = False
    p['is_active'] = False
    p['published'] = False
    p['scheduled'] = False
    p['draft_id'] = None
    p['upload_state'] = 'NOT_UPLOADED_BLOCKED'
    p['status_note'] = 'Draft intent only. Not written to Supabase or the admin backend.'
    p['seoSchemaProductData'] = None
    p['seoCanonicalUrl'] = f"https://www.alzoal.sa/store/{p['seoSlug']}"
    p['delivery_note'] = 'Delivery, warehouse, stock and price are not verified. Preserve existing category rules; do not assume nationwide delivery.'
    p['duplicate_check'] = {
        'status': 'NO_MATCH_FOUND_BY_NAME_AND_SKU_IN_LIVE_PUBLIC_CATALOG',
        'checked_against': ['Legit Update', 'bakery', 'soap', 'coffe', 'dark coffe'],
        'method': 'Public /api/products names, categories and SKUs; no visual image match against live products',
        'visual_duplicate_check': 'NOT TESTED',
    }

package = {
    'batch_id': 'zoal-zip-20261224-sample',
    'created_date': '2026-12-24',
    'source_zip': {
        'filename': ZIP_NAME,
        'attachment_path': ZIP_PATH,
        'sha256': ZIP_SHA,
        'bytes': os.path.getsize(os.path.join(ROOT, '..', '..', ZIP_PATH)),
        'original_images': 500,
        'format': 'WebP',
        'note': 'User prompt said about 777 optimized WebP images; the actual ZIP contains 500 WebP files.',
    },
    'target_repository': 'AL-ZOAL/zoal-website',
    'target_admin_email_given_by_user': 'rkinfinity.official@gmail.com',
    'review_status': 'OFFLINE_PACKAGE_ONLY_BLOCKED_BEFORE_LIVE_DRAFT_WRITE',
    'blocking_issues': [
        'No authorized admin session token or admin login is available in this workspace.',
        'Public GET /api/products returns every zoal_supabase_products row and does not filter is_active or status, so a Draft/inactive product could appear publicly.',
        'The product save path treats Draft as active: is_active is false only for Hidden or Archived.',
        'The admin form auto-generates SKU and barcode and defaults price/stock when fields are blank; using it unchanged would invent data.',
        'No live cosmetics/beauty category exists in /api/categories (live list: coffee, bakery, market, fashion, thobes).',
    ],
    'safety': {
        'live_writes': 0,
        'images_uploaded': 0,
        'drafts_saved': 0,
        'products_published': 0,
        'existing_products_modified': 0,
        'existing_storage_modified': 0,
        'migrations_run': 0,
        'source_originals_preserved': True,
        'source_originals_path': 'out/product-import-20261224/extracted/ (unchanged copies in workspace; ZIP untouched)',
    },
    'samples': samples,
}
with open(os.path.join(ROOT, 'sample_drafts_offline.json'), 'w', encoding='utf-8') as fh:
    json.dump(package, fh, ensure_ascii=False, indent=2)

# Flattened review CSV for quick human review.
csv_fields = ['sample_id', 'title_en', 'title_ar', 'category', 'subcategory', 'brand', 'sku', 'price', 'stock', 'main_image', 'image_count', 'original_total_kb', 'optimized_total_kb', 'reduction_pct', 'missing_fields', 'review_status', 'draft_id', 'upload_state']
with open(os.path.join(ROOT, 'sample_drafts_review.csv'), 'w', newline='', encoding='utf-8-sig') as fh:
    wr = csv.DictWriter(fh, fieldnames=csv_fields)
    wr.writeheader()
    for p in samples:
        wr.writerow({
            'sample_id': p['sample_id'], 'title_en': p['name'], 'title_ar': p['nameAr'],
            'category': p['category'], 'subcategory': p['subcategory'], 'brand': p.get('brand') or '',
            'sku': p.get('sku') or '', 'price': '', 'stock': '',
            'main_image': p['image_gallery'][0]['optimized_local_path'],
            'image_count': p['image_metrics']['image_count'],
            'original_total_kb': p['image_metrics']['original_total_kb'],
            'optimized_total_kb': p['image_metrics']['optimized_total_kb'],
            'reduction_pct': p['image_metrics']['reduction_pct'],
            'missing_fields': '; '.join(p.get('missing_fields', [])),
            'review_status': p['review_status'], 'draft_id': '', 'upload_state': p['upload_state'],
        })

# Print summary.
print('groups', len(groups))
print('samples', len(samples))
print('sample images', sum(len(p['image_gallery']) for p in samples))
print('sample original KB', round(sum(p['image_metrics']['original_total_kb'] for p in samples), 1))
print('sample optimized KB', round(sum(p['image_metrics']['optimized_total_kb'] for p in samples), 1))

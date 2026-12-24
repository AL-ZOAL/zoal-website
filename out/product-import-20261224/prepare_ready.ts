import fs from 'fs';
import path from 'path';
import { friendlyToUUID } from '../../src/lib/uuidMapper.ts';

const root = path.dirname(new URL(import.meta.url).pathname);
const pkg = JSON.parse(fs.readFileSync(path.join(root, 'sample_drafts_offline.json'), 'utf8'));
const uploaded = JSON.parse(fs.readFileSync(path.join(root, 'uploaded_images.json'), 'utf8'));

const bySample = new Map<string, any[]>();
for (const img of uploaded.images) {
  const list = bySample.get(img.sample_id) || [];
  list.push(img);
  bySample.set(img.sample_id, list);
}

const now = new Date().toISOString();
const readySamples = pkg.samples.map((s: any, idx: number) => {
  const imgs = (bySample.get(s.sample_id) || []).slice().sort((a, b) => a.order - b.order);
  const expected = s.image_gallery.length;
  if (imgs.length !== expected) throw new Error(`${s.sample_id}: expected ${expected} uploaded images, got ${imgs.length}`);

  const publicUrls = imgs.map((x: any) => x.public_url);
  const friendlyId = `zoal-draft-20261224-${String(idx + 1).padStart(2, '0')}`;
  const id = friendlyToUUID(friendlyId);
  const gallery = s.image_gallery.map((g: any) => {
    const u = imgs.find((x: any) => x.source_index === g.source_index);
    if (!u) throw new Error(`${s.sample_id}: missing upload for index ${g.source_index}`);
    return {
      ...g,
      storage_path: u.storage_path,
      storage_path_pending: undefined,
      public_url: u.public_url,
      public_url_pending: undefined,
      upload_status: 'UPLOADED',
    };
  });
  const main = publicUrls[0];
  return {
    ...s,
    id,
    friendly_id: friendlyId,
    draft_id: id,
    is_active: false,
    isActive: false,
    published: false,
    scheduled: false,
    status: 'Draft',
    createdAt: now.slice(0, 10),
    updatedAt: now,
    updated_at: now,
    images: publicUrls,
    image_urls: publicUrls,
    image: main,
    image_url: main,
    imageUrl: main,
    thumbnail: main,
    seoOpenGraphImage: main,
    image_gallery: gallery,
    upload_state: 'IMAGES_UPLOADED_DRAFT_PENDING_PRODUCTION_FIX',
    image_url_state: 'UPLOADED_PUBLIC_URLS',
    storage_bucket: 'products',
    storage_prefix: `products/drafts/zoal-batch-20261224/${s.seoSlug}`,
  };
});

const out = {
  batch_id: pkg.batch_id,
  prepared_at: now,
  status: 'READY_TO_INSERT_DRAFT_ONLY',
  note: 'Wait for production www.alzoal.sa to run commit 1ff0aaa before inserting these rows.',
  samples: readySamples,
};
fs.writeFileSync(path.join(root, 'sample_drafts_ready.json'), JSON.stringify(out, null, 2));
console.log(JSON.stringify({
  samples: readySamples.length,
  images: readySamples.reduce((n: number, s: any) => n + s.images.length, 0),
  ids: readySamples.map((s: any) => [s.sample_id, s.friendly_id, s.draft_id]),
}, null, 2));

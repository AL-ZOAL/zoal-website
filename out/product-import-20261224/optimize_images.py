#!/usr/bin/env python3
"""Optimize all source product images without upscaling, retouching, or changing product content.
Writes optimized WebP copies and a detailed before/after manifest."""
import csv, hashlib, math, os, sys
sys.path.insert(0, os.path.join(os.path.dirname(__file__), 'pylibs'))
from PIL import Image, ImageChops, ImageStat

ROOT = os.path.dirname(__file__)
SRC = os.path.join(ROOT, 'extracted')
DST = os.path.join(ROOT, 'optimized')
os.makedirs(DST, exist_ok=True)
MAX_EDGE = 1600
TARGET_MAX_BYTES = 300 * 1024

def sha(path):
    h = hashlib.sha256()
    with open(path, 'rb') as f:
        for chunk in iter(lambda: f.read(1 << 20), b''):
            h.update(chunk)
    return h.hexdigest()

rows = []
files = sorted(f for f in os.listdir(SRC) if f.lower().endswith('.webp'))
from PIL import ImageOps
for i, f in enumerate(files):
    src_path = os.path.join(SRC, f)
    dst_path = os.path.join(DST, f)
    orig_bytes = os.path.getsize(src_path)
    with Image.open(src_path) as src:
        fmt = src.format
        mode = src.mode
        ow, oh = src.size
        im = ImageOps.exif_transpose(src).convert('RGB')
        w, h = im.size
        scale = min(1.0, MAX_EDGE / max(w, h))
        nw, nh = round(w * scale), round(h * scale)
        resized = im.resize((nw, nh), Image.Resampling.LANCZOS)
        # Preserve detail first, only step quality down when over the 300 KB target.
        quality_used = 84
        chosen = None
        for q in (84, 81, 78, 75, 72):
            from io import BytesIO
            buf = BytesIO()
            resized.save(buf, 'WEBP', quality=q, method=4)
            data = buf.getvalue()
            quality_used = q
            chosen = data
            if len(data) <= TARGET_MAX_BYTES:
                break
        with open(dst_path, 'wb') as out:
            out.write(chosen)
        opt_bytes = len(chosen)
        with Image.open(dst_path) as opt:
            opt_w, opt_h = opt.size
            opt_format = opt.format
            opt_mode = opt.mode
            # Compare content after scaling optimized copy back to the resized size.
            back = opt.convert('RGB').resize((nw, nh), Image.Resampling.LANCZOS)
            diff = ImageChops.difference(resized, back)
            stat = ImageStat.Stat(diff)
            mean_abs_diff = sum(stat.mean) / 3.0
            rms_diff = math.sqrt(sum(x * x for x in stat.rms) / 3.0)
        ar_orig = ow / oh
        ar_opt = opt_w / opt_h
        ar_delta_pct = abs(ar_opt - ar_orig) / ar_orig * 100
        reduction = orig_bytes - opt_bytes
        pct = reduction / orig_bytes * 100 if orig_bytes else 0
        status = 'OPTIMIZED'
        notes = []
        if opt_bytes > TARGET_MAX_BYTES:
            status = 'OPTIMIZED_LARGE_RETAINED'
            notes.append('over 300KB target; retained for detail')
        if opt_bytes > orig_bytes:
            status = 'OPTIMIZED_NOT_SMALLER'
            notes.append('optimized file larger than source')
        if ar_delta_pct > 0.2:
            status = 'REVIEW_ASPECT'
            notes.append(f'aspect delta {ar_delta_pct:.2f}%')
        if i == 201:
            notes.append('blank red source image; exclude from catalog')
        if 260 <= i <= 278:
            notes.append('red background; manual background cleanup recommended; no retouch applied')
        rows.append({
            'index': i,
            'filename': f,
            'source_zip': 'IMG_20260614_214746.zip',
            'source_path': f'.cloud-attachments/6b18054690cc343980e61c7dac6468efad1664550caa23d4735c7734b8b01774.zip!{f}',
            'original_format': fmt,
            'original_width': ow,
            'original_height': oh,
            'original_bytes': orig_bytes,
            'original_kb': round(orig_bytes / 1024, 1),
            'optimized_format': opt_format,
            'optimized_width': opt_w,
            'optimized_height': opt_h,
            'optimized_bytes': opt_bytes,
            'optimized_kb': round(opt_bytes / 1024, 1),
            'quality_used': quality_used,
            'reduction_bytes': reduction,
            'reduction_pct': round(pct, 2),
            'aspect_delta_pct': round(ar_delta_pct, 4),
            'mean_abs_diff_0_255': round(mean_abs_diff, 3),
            'rms_diff_0_255': round(rms_diff, 3),
            'original_sha256': sha(src_path),
            'optimized_sha256': sha(dst_path),
            'optimized_path': f'optimized/{f}',
            'status': status,
            'notes': '; '.join(notes),
        })
    if (i + 1) % 50 == 0:
        print('processed', i + 1, flush=True)

fields = list(rows[0].keys())
with open(os.path.join(ROOT, 'image_optimization_manifest.csv'), 'w', newline='', encoding='utf-8') as fh:
    wr = csv.DictWriter(fh, fieldnames=fields)
    wr.writeheader(); wr.writerows(rows)

orig_total = sum(r['original_bytes'] for r in rows)
opt_total = sum(r['optimized_bytes'] for r in rows)
from collections import Counter
print('files', len(rows))
print('original total MB', round(orig_total / 1048576, 2), 'bytes', orig_total)
print('optimized total MB', round(opt_total / 1048576, 2), 'bytes', opt_total)
print('reduction MB', round((orig_total-opt_total) / 1048576, 2), 'pct', round((orig_total-opt_total)/orig_total*100, 2))
print('status', Counter(r['status'] for r in rows))
print('quality', Counter(r['quality_used'] for r in rows))
print('optimized KB min/median/max', min(r['optimized_kb'] for r in rows), sorted(r['optimized_kb'] for r in rows)[len(rows)//2], max(r['optimized_kb'] for r in rows))
print('over 300KB', sum(1 for r in rows if r['optimized_bytes'] > 300*1024), 'under 100KB', sum(1 for r in rows if r['optimized_bytes'] < 100*1024))
print('mean_abs_diff max', max(r['mean_abs_diff_0_255'] for r in rows), 'median', sorted(r['mean_abs_diff_0_255'] for r in rows)[len(rows)//2])
print('lowest RMS rows:')
for r in sorted(rows, key=lambda x: -x['rms_diff_0_255'])[:10]:
    print(r['index'], r['filename'], r['rms_diff_0_255'], r['mean_abs_diff_0_255'], r['status'])

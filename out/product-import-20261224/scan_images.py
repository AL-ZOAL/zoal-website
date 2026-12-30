#!/usr/bin/env python3
"""Read-only scan of extracted source WebP images. Writes image_scan.csv and summary."""
import csv, os, sys, re, statistics, json
sys.path.insert(0, os.path.join(os.path.dirname(__file__), 'pylibs'))
from PIL import Image

base = os.path.join(os.path.dirname(__file__), 'extracted')
out = os.path.dirname(__file__)
files = sorted(f for f in os.listdir(base) if f.lower().endswith('.webp'))
rows = []
for f in files:
    p = os.path.join(base, f)
    size = os.path.getsize(p)
    with Image.open(p) as im:
        w, h = im.size
        mode = im.mode
        fmt = im.format
        has_alpha = ('A' in mode) or (mode == 'P' and 'transparency' in im.info)
    m = re.match(r'IMG_(\d{8})_(\d{6})', f)
    date = m.group(1) if m else ''
    time = m.group(2) if m else ''
    rows.append({'filename': f, 'bytes': size, 'kb': round(size/1024, 1), 'width': w, 'height': h,
                 'longest': max(w, h), 'mode': mode, 'format': fmt, 'alpha': has_alpha,
                 'date': date, 'time': time, 'date_time': f'{date}_{time}'})

with open(os.path.join(out, 'image_scan.csv'), 'w', newline='', encoding='utf-8') as fh:
    wr = csv.DictWriter(fh, fieldnames=list(rows[0].keys()))
    wr.writeheader(); wr.writerows(rows)

print('files', len(rows))
print('total bytes', sum(r['bytes'] for r in rows), 'MB', round(sum(r['bytes'] for r in rows)/1048576, 2))
from collections import Counter, defaultdict
print('format', Counter(r['format'] for r in rows))
print('mode', Counter(r['mode'] for r in rows))
print('alpha', Counter(r['alpha'] for r in rows))
print('dates', Counter(r['date'] for r in rows))
dims = Counter((r['width'], r['height']) for r in rows)
print('top dimensions', dims.most_common(20))
print('unique dimensions', len(dims))
longs = sorted(r['longest'] for r in rows)
print('longest min/median/p90/max', longs[0], statistics.median(longs), longs[int(len(longs)*0.9)], longs[-1])
kbs = sorted(r['kb'] for r in rows)
print('KB min/median/p90/max', kbs[0], round(statistics.median(kbs),1), kbs[int(len(kbs)*0.9)], kbs[-1])
print('over 300KB', sum(1 for r in rows if r['bytes'] > 300*1024), 'under 100KB', sum(1 for r in rows if r['bytes'] < 100*1024), 'over 250KB', sum(1 for r in rows if r['bytes'] > 250*1024))
# Time clusters: gap > 90 seconds starts new cluster
clusters = []
cur = []
prev = None
for r in rows:
    t = r['date_time']
    from datetime import datetime
    dt = datetime.strptime(t, '%Y%m%d_%H%M%S')
    if prev is not None and (dt - prev).total_seconds() > 90:
        clusters.append(cur); cur = []
    cur.append(r); prev = dt
if cur: clusters.append(cur)
print('time clusters (gap>90s):', len(clusters))
with open(os.path.join(out, 'time_clusters.csv'), 'w', newline='', encoding='utf-8') as fh:
    wr = csv.writer(fh)
    wr.writerow(['cluster', 'count', 'start', 'end', 'files'])
    for i, c in enumerate(clusters, 1):
        wr.writerow([i, len(c), c[0]['date_time'], c[-1]['date_time'], ' '.join(x['filename'] for x in c)])
print('cluster sizes', Counter(len(c) for c in clusters).most_common(20))
for i, c in enumerate(clusters, 1):
    print(f'C{i:02d} n={len(c)} {c[0]["date_time"]}..{c[-1]["date_time"]} {c[0]["filename"]}..{c[-1]["filename"]}')

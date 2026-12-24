#!/usr/bin/env python3
"""Build numbered contact sheets of all extracted images (read-only)."""
import os, sys, math
sys.path.insert(0, os.path.join(os.path.dirname(__file__), 'pylibs'))
from PIL import Image, ImageDraw, ImageFont

base = os.path.join(os.path.dirname(__file__), 'extracted')
out = os.path.join(os.path.dirname(__file__), 'contact_sheets')
os.makedirs(out, exist_ok=True)
files = sorted(f for f in os.listdir(base) if f.lower().endswith('.webp'))
cols, rows = 4, 5
per = cols * rows
cell_w, cell_h = 300, 340
thumb_w, thumb_h = 288, 288
try:
    font = ImageFont.truetype('/usr/share/fonts/truetype/dejavu/DejaVuSans.ttf', 13)
    font_b = ImageFont.truetype('/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf', 18)
except Exception:
    font = font_b = ImageFont.load_default()

for s in range(math.ceil(len(files) / per)):
    chunk = files[s*per:(s+1)*per]
    sheet = Image.new('RGB', (cols*cell_w, rows*cell_h), (30, 30, 30))
    d = ImageDraw.Draw(sheet)
    for i, f in enumerate(chunk):
        idx = s*per + i
        r, c = divmod(i, cols)
        x0, y0 = c*cell_w, r*cell_h
        try:
            with Image.open(os.path.join(base, f)) as im:
                im = im.convert('RGB')
                im.thumbnail((thumb_w, thumb_h), Image.LANCZOS)
                # center on dark grey
                ox = x0 + 6 + (thumb_w - im.width)//2
                oy = y0 + 6 + (thumb_h - im.height)//2
                sheet.paste(im, (ox, oy))
        except Exception as e:
            d.text((x0+10, y0+100), f'ERR {e}', fill=(255,80,80), font=font)
        d.text((x0+6, y0+298), f'#{idx:03d} {f.replace("IMG_2026", "").replace(".webp", "")}', fill=(255,255,255), font=font)
    sheet.save(os.path.join(out, f'sheet_{s+1:02d}.jpg'), quality=88)
print('sheets', math.ceil(len(files)/per), 'files', len(files))

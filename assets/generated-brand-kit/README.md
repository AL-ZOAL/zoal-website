# ZOAL Brand Kit (Generated Assets)

Generated from the supplied ZOAL gold crest logo. These files are standalone
assets only. No website code or configuration file was changed, and nothing
here is linked into the site yet.

## Generated files

| File | Use | Pixel dimensions | File size |
| --- | --- | --- | --- |
| `favicon.ico` | Multi-size favicon (16, 32, 48) | 16×16, 32×32, 48×48 | 7.8 KB (7,999 bytes) |
| `favicon-16x16.png` | Favicon — browser tab | 16×16 | 0.7 KB (744 bytes) |
| `favicon-32x32.png` | Favicon — browser tab / taskbar | 32×32 | 2.3 KB (2,361 bytes) |
| `favicon-48x48.png` | Favicon — desktop / large tab | 48×48 | 4.7 KB (4,840 bytes) |
| `apple-touch-icon.png` | iOS home-screen icon (#0A0A0A, padded) | 180×180 | 37.9 KB (38,784 bytes) |
| `android-chrome-192x192.png` | Android home-screen icon | 192×192 | 44.7 KB (45,772 bytes) |
| `android-chrome-512x512.png` | Android / PWA icon | 512×512 | 275.7 KB (282,293 bytes) |
| `maskable-icon-512x512.png` | Adaptive / maskable icon (central 80% safe zone) | 512×512 | 272.3 KB (278,871 bytes) |
| `zoal-logo-square-1024.png` | Square logo — dark background | 1024×1024 | 1093.4 KB (1,119,591 bytes) |
| `zoal-logo-transparent.png` | Transparent crest cutout (RGBA) | 709×693 | 1079.4 KB (1,105,322 bytes) |
| `zoal-logo-dark-wide.png` | Wide logo banner — dark background | 1200×630 | 468.3 KB (479,577 bytes) |
| `og-image.png` | Open Graph / Facebook / WhatsApp preview | 1200×630 | 364.5 KB (373,272 bytes) |
| `twitter-card.png` | Twitter / X large summary card | 1200×600 | 327.7 KB (335,610 bytes) |

`README.md` (this file) is documentation only. It has no pixel dimensions.

Notes:
- Every raster asset is derived from the original gold emblem, crown, and
  "ZOAL / PREMIUM QUALITY EST. 2025" lettering. The artwork is cropped and
  resized, not redrawn.
- Dark backgrounds use `#0A0A0A` at the edges with a subtle warm gold glow
  centered behind the crest.
- `favicon.ico` contains three PNG-compressed frames: 16×16, 32×32, and 48×48.
- `maskable-icon-512x512.png` keeps the full emblem inside the central 80%
  safe circle, so circular, squircle, and rounded-square masks can crop the
  edges without cutting the crest.
- `zoal-logo-transparent.png` has a real alpha channel. The outer leather
  background is removed; the dark interior textures of the crest are kept.

## How to apply later (manual)

1. Copy the image files to your site's public root (for example `public/`).
2. Paste the snippet below into the `<head>` of `index.html`.
3. Replace `https://your-domain.com` with your live domain.
4. If you use a PWA manifest, add the 192, 512, and maskable PNG icons there.
   This kit does not create or change a manifest file.

```html
<!-- Favicons -->
<link rel="icon" href="/favicon.ico" sizes="any">
<link rel="icon" type="image/png" sizes="16x16" href="/favicon-16x16.png">
<link rel="icon" type="image/png" sizes="32x32" href="/favicon-32x32.png">
<link rel="icon" type="image/png" sizes="48x48" href="/favicon-48x48.png">

<!-- Apple / Android / PWA -->
<link rel="apple-touch-icon" sizes="180x180" href="/apple-touch-icon.png">
<link rel="icon" type="image/png" sizes="192x192" href="/android-chrome-192x192.png">
<link rel="icon" type="image/png" sizes="512x512" href="/android-chrome-512x512.png">
<!-- Maskable icon: list it in your web app manifest with "purpose": "maskable". -->
<meta name="theme-color" content="#0A0A0A">

<!-- Open Graph / social preview -->
<meta property="og:image" content="https://your-domain.com/og-image.png">
<meta property="og:image:type" content="image/png">
<meta property="og:image:width" content="1200">
<meta property="og:image:height" content="630">
<meta property="og:image:alt" content="ZOAL gold crest on a dark luxury background">
<meta name="twitter:card" content="summary_large_image">
<meta name="twitter:image" content="https://your-domain.com/twitter-card.png">
<meta name="twitter:image:alt" content="ZOAL gold crest on a dark luxury background">
```

If you add a web app manifest later, these entries cover the Android and
maskable icons (this kit does not create a manifest file):

```json
{
  "icons": [
    { "src": "/android-chrome-192x192.png", "sizes": "192x192", "type": "image/png" },
    { "src": "/android-chrome-512x512.png", "sizes": "512x512", "type": "image/png" },
    { "src": "/maskable-icon-512x512.png", "sizes": "512x512", "type": "image/png", "purpose": "maskable" }
  ]
}
```

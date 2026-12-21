-- =========================================================================
--             AL ZOAL - USE OPTIMIZED FAVICON ASSET
-- =========================================================================
-- Version: 075
-- Purpose: Point the stored favicon at the 64x64 optimized PNG instead of the
--          650 KB full-size JPG. Custom favicon values are preserved.

UPDATE public.branding_settings
SET
  favicon = '/images/branding/zoallogo-favicon.png',
  updated_at = NOW()
WHERE id = 1
  AND (
    favicon IS NULL OR favicon = '' OR favicon IN (
      '/images/branding/zoallogo.jpg',
      '/images/branding/zoal%20logo.4.jpeg',
      '/images/branding/zoal logo.4.jpeg',
      '/assets/branding/zoal-main-logo.jpg',
      '/images/branding/zoal-logo.jpg',
      '/images/branding/zoal-logo-4.jpg',
      '/images/branding/zoal-logo-4.png',
      '/images/zoal-logo-4.jpg',
      '/images/zoal_logo_transparent.png',
      '/images/branding/zoal%20logo,4-1.jpeg',
      '/assets/branding/favicon.jpg'
    )
  );

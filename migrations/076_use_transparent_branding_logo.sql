-- =========================================================================
--             AL ZOAL - USE TRANSPARENT CREST FOR BRANDING LOGO
-- =========================================================================
-- Version: 076
-- Purpose: Replace the uploaded checkerboard JPG logo path with the clean
--          transparent PNG crest. The uploaded JPG file itself is unchanged.

UPDATE public.branding_settings
SET
  business_logo = CASE
    WHEN business_logo = '/images/branding/zoallogo.jpg'
      THEN '/images/branding/zoallogo-transparent.png'
    ELSE business_logo
  END,
  favicon = CASE
    WHEN favicon = '/images/branding/zoallogo.jpg'
      THEN '/images/branding/zoallogo-favicon.png'
    ELSE favicon
  END,
  updated_at = NOW()
WHERE id = 1
  AND (
    business_logo = '/images/branding/zoallogo.jpg'
    OR favicon = '/images/branding/zoallogo.jpg'
  );

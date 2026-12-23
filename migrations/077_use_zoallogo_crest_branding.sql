-- =========================================================================
--             AL ZOAL - SWITCH DEFAULT BRANDING LOGO TO CREST + FAVICON
-- =========================================================================
-- Version: 077
-- Purpose: Use the approved branding assets only when branding_settings
--          still holds a current default or known legacy value. Custom values
--          are not changed.
--
--           business_logo -> /images/branding/zoallogo-crest.png
--           favicon      -> /images/branding/zoallogo-favicon.png
--
-- Scope: id = 1 only. RLS and policies are unchanged.

-- Approved default and legacy values that this migration may replace.
-- Keep this list in sync with resolveBrandingLogo/resolveBrandingFavicon.
WITH target_defaults AS (
  SELECT id
  FROM public.branding_settings
  WHERE id = 1
    AND (
      business_logo IS NULL
      OR business_logo = ''
      OR business_logo = '/images/branding/zoallogo.jpg'
      OR business_logo = '/images/branding/zoallogo-transparent.png'
      OR business_logo IN (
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
      OR favicon IS NULL
      OR favicon = ''
      OR favicon = '/images/branding/zoallogo.jpg'
      OR favicon IN (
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
    )
)
UPDATE public.branding_settings b
SET
  business_logo = CASE
    WHEN business_logo IS NULL
      OR business_logo = ''
      OR business_logo = '/images/branding/zoallogo.jpg'
      OR business_logo = '/images/branding/zoallogo-transparent.png'
      OR business_logo IN (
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
      ) THEN '/images/branding/zoallogo-crest.png'
    ELSE business_logo
  END,
  favicon = CASE
    WHEN favicon IS NULL
      OR favicon = ''
      OR favicon = '/images/branding/zoallogo.jpg'
      OR favicon IN (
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
      ) THEN '/images/branding/zoallogo-favicon.png'
    ELSE favicon
    ELSE favicon
  END,
  updated_at = NOW()
FROM target_defaults d
WHERE b.id = d.id;

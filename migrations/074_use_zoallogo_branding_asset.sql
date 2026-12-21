-- =========================================================================
--             AL ZOAL - SWITCH DEFAULT BRANDING LOGO TO zoallogo.jpg
-- =========================================================================
-- Version: 074
-- Purpose: Use the uploaded /images/branding/zoallogo.jpg as the default
--          business logo and favicon. Custom branding values are preserved.

UPDATE public.branding_settings
SET
  business_logo = CASE
    WHEN business_logo IS NULL OR business_logo = '' OR business_logo IN (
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
    ) THEN '/images/branding/zoallogo.jpg'
    ELSE business_logo
  END,
  favicon = CASE
    WHEN favicon IS NULL OR favicon = '' OR favicon IN (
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
    ) THEN '/images/branding/zoallogo.jpg'
    ELSE favicon
  END,
  updated_at = NOW()
WHERE id = 1
  AND (
    business_logo IS NULL OR business_logo = '' OR business_logo IN (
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
    OR favicon IS NULL OR favicon = '' OR favicon IN (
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

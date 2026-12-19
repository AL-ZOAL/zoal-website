-- =========================================================================
-- 072_single_coupon_redemption_rollback_trigger.sql
--
-- 046 and 047 each added an AFTER DELETE trigger on zoal_coupon_redemptions
-- that decrements zoal_coupons.usage_count. Both triggers stay active, so one
-- redemption delete can decrement usage_count twice.
--
-- This migration keeps exactly one decrement:
--   1. Keep the canonical function public.rollback_coupon_redemption_usage().
--   2. Drop every rollback trigger on the redemption table that calls either
--      known rollback function in schema public (any trigger name).
--      Triggers that call other functions are never removed.
--   3. Create one AFTER DELETE trigger that calls the canonical function.
--
-- Safe to re-run. Does not change data, tables or the redemption insert path.
-- =========================================================================

CREATE OR REPLACE FUNCTION public.rollback_coupon_redemption_usage()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
BEGIN
  IF OLD.coupon_id IS NULL THEN
    RETURN OLD;
  END IF;

  UPDATE public.zoal_coupons
     SET usage_count = GREATEST(0, COALESCE(usage_count, 0) - 1)
   WHERE id = OLD.coupon_id;
  RETURN OLD;
END;
$$;

REVOKE ALL ON FUNCTION public.rollback_coupon_redemption_usage()
  FROM PUBLIC, anon, authenticated;

-- Remove every existing rollback trigger on this table, including duplicates
-- that use the 046 trigger or function name. Collect all names first, then
-- drop them. Only triggers on this table that call one of the two rollback
-- functions in schema public are matched; all other triggers are untouched.
DO $$
DECLARE
  v_trigger_names text[];
  v_trigger_name text;
BEGIN
  SELECT COALESCE(array_agg(tg.tgname), ARRAY[]::text[])
    INTO v_trigger_names
  FROM pg_trigger tg
  JOIN pg_proc p ON p.oid = tg.tgfoid
  JOIN pg_namespace pn ON pn.oid = p.pronamespace
  JOIN pg_class c ON c.oid = tg.tgrelid
  JOIN pg_namespace n ON n.oid = c.relnamespace
  WHERE n.nspname = 'public'
    AND c.relname = 'zoal_coupon_redemptions'
    AND NOT tg.tgisinternal
    AND pn.nspname = 'public'
    AND p.prorettype = 'trigger'::regtype
    AND p.proname IN (
      'rollback_coupon_usage_on_redemption_delete',
      'rollback_coupon_redemption_usage'
    );

  FOREACH v_trigger_name IN ARRAY v_trigger_names
  LOOP
    EXECUTE format(
      'DROP TRIGGER IF EXISTS %I ON public.zoal_coupon_redemptions',
      v_trigger_name
    );
  END LOOP;
END $$;

CREATE TRIGGER trg_rollback_coupon_redemption_usage
AFTER DELETE ON public.zoal_coupon_redemptions
FOR EACH ROW
EXECUTE FUNCTION public.rollback_coupon_redemption_usage();

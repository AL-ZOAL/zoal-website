-- 071_rls_helper_execute_grants.sql
-- RLS policies call these role helpers. If the caller role has no EXECUTE on a
-- helper, PostgreSQL stops the whole statement with
-- "permission denied for function ..." instead of just returning no rows.
-- That broke public reads (for example GET /api/blog and GET /api/support/kb).
-- The helpers are SECURITY DEFINER booleans: they return false/null for anon,
-- so granting EXECUTE to anon only lets the policy run. It does not expose data.

GRANT EXECUTE ON FUNCTION public.is_blog_staff_role() TO anon, authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.is_support_staff_role() TO anon, authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.is_privileged_role() TO anon, authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.is_admin_or_owner() TO anon, authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.get_auth_user_role() TO anon, authenticated, service_role;

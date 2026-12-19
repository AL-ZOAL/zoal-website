# External SQL Paths (outside reviewed migration manifest)

These 12 SQL files are not listed in `migrations/manifest.json` and are not
applied by the reviewed migration runner (`npm run migrate`). They are retained
as historical/corrective SQL and are operator-controlled paths only.

## Execution-path audit

| # | File | Referenced by package script / CI | Supabase CLI discoverable | Classification | Could bypass reviewed runner |
|---|------|-----------------------------------|---------------------------|----------------|------------------------------|
| 1 | `supabase/migrations/039_harden_system_notifications.sql` | No | Only if `supabase/config.toml` is added (conventional path) | Corrective (notification hardening) | Yes, via manual Dashboard/CLI SQL |
| 2 | `supabase/migrations/040_harden_system_notification_rls.sql` | No | Only if `supabase/config.toml` is added | Corrective (RLS hardening) | Yes, via manual Dashboard/CLI SQL |
| 3 | `supabase/migrations/041_guest_order_retry_security.sql` | No | Only if `supabase/config.toml` is added | Corrective (guest retry security) | Yes, via manual Dashboard/CLI SQL |
| 4 | `supabase/migrations/041_system_notification_state_sync.sql` | No | Only if `supabase/config.toml` is added | Corrective (state sync) | Yes, via manual Dashboard/CLI SQL |
| 5 | `supabase/migrations/042_enable_system_notification_realtime.sql` | No | Only if `supabase/config.toml` is added | Corrective (realtime publication) | Yes, via manual Dashboard/CLI SQL |
| 6 | `supabase/migrations/043_executive_forecast_production.sql` | No | Only if `supabase/config.toml` is added | Corrective (forecast hardening) | Yes, via manual Dashboard/CLI SQL |
| 7 | `supabase/migrations/053_enterprise_health_observability.sql` | No | Only if `supabase/config.toml` is added | Additive (health observability) | Yes, via manual Dashboard/CLI SQL |
| 8 | `supabase/migrations/060_staff_order_operations.sql` | No | Only if `supabase/config.toml` is added | Additive (staff order fields) | Yes, via manual Dashboard/CLI SQL |
| 9 | `supabase/migrations/20260831_harden_kpi_rpc_execute_permissions.sql` | No | Only if `supabase/config.toml` is added | Corrective (RPC permissions) | Yes, via manual Dashboard/CLI SQL |
| 10 | `supabase/migrations/20260916000000_create_zoal_third_party_integrations.sql` | CI workflow checks file existence only (no execution) | Only if `supabase/config.toml` is added | Additive (integration registry) | Yes, via manual Dashboard/CLI SQL |
| 11 | `supabase/migrations/99999999999999_create_zoal_gtm_settings.sql` | No | Only if `supabase/config.toml` is added | Additive (GTM settings) | Yes, via manual Dashboard/CLI SQL |
| 12 | `supabase_migration.sql` | No | No (not in `supabase/migrations/`) | Historical schema/RLS bundle | Yes, via manual Dashboard SQL |

## Notes

- No `supabase/config.toml` exists in this repository, so the Supabase CLI cannot discover or apply these files without an operator first creating configuration.
- The reviewed runner does not read `supabase/migrations/` or `supabase_migration.sql`.
- Dashboard/manual SQL execution is an external operator-controlled path and cannot be technically blocked from the repository.
- These files are not added to `migrations/manifest.json` automatically. Any future inclusion requires explicit review.
export type DashboardView = 'customer' | 'admin' | 'owner';

/** Role-based default view for the account dashboard. Only staff use the Staff Dashboard. */
export function resolveDashboardView(currentPage: string | undefined, role: unknown): DashboardView {
  const page = String(currentPage || '').replace(/^\/+|\/+$/g, '').toLowerCase();
  // Order tracking always opens the customer Track Orders view for signed-in users.
  if (page === 'track' || page === 'track-order') return 'customer';
  const normalizedRole = String(role || 'customer').trim().toLowerCase();
  if (normalizedRole === 'staff') return 'admin';
  return 'customer';
}

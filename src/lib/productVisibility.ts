const NON_PUBLIC_STATUSES = ['draft', 'hidden', 'archived', 'scheduled'];

/**
 * Drafts and other non-public statuses must never be treated as active.
 * Missing status is kept public for backward compatibility with old rows.
 */
export function isProductStatusActive(status: unknown): boolean {
  if (status === undefined || status === null || status === '') return true;
  return !NON_PUBLIC_STATUSES.includes(String(status).trim().toLowerCase());
}

/**
 * Public catalog rows must be active and must not carry a Draft/Hidden status.
 */
export function isProductRowPublic(row: any): boolean {
  if (!row) return false;
  if (row.is_active === false) return false;
  const data = row.data && typeof row.data === 'object' ? row.data : {};
  if (!isProductStatusActive(data.status)) return false;
  if (String(data.visibility || 'Public').trim().toLowerCase() === 'hidden') return false;
  if (data.isActive === false || data.is_active === false || data.published === false) return false;
  return true;
}

/**
 * Staff-side catalog views may include Draft/Hidden/Archived rows.
 */
export function canViewNonPublicProducts(user: any): boolean {
  const role = String(user?.role || '').trim().toLowerCase();
  return ['owner', 'admin', 'manager', 'staff'].includes(role);
}

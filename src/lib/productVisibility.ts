// Product row visibility helpers.
// Pure functions: no side effects, no React, no DB access.

type ProductRow = {
  is_active?: boolean | null;
  isActive?: boolean | null;
  data?: unknown;
};

export function isProductRowPublic(row: ProductRow | null | undefined): boolean {
  if (!row) return false;
  if (row.is_active === false || row.isActive === false) return false;
  return true;
}

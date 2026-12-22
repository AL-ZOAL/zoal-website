/** Shared state for the public product catalog request. */
export type CatalogStatus = 'loading' | 'ready' | 'error';

let currentStatus: CatalogStatus = 'loading';

export function getCatalogStatus(): CatalogStatus {
  return currentStatus;
}

export function setCatalogStatus(next: CatalogStatus): void {
  if (currentStatus === next) return;
  currentStatus = next;
  if (typeof window !== 'undefined') {
    window.dispatchEvent(new CustomEvent<CatalogStatus>('zoal-catalog-status', { detail: next }));
  }
}

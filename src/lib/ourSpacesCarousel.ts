// Pure helpers for the Our Spaces depth carousel.
// Kept separate so the navigation/positioning logic can be unit tested
// without a DOM or React rendering environment.

export const AUTOPLAY_INTERVAL_MS = 5000;
export const SWIPE_THRESHOLD_PX = 40;

export function goNextIndex(prev: number, count: number): number {
  if (count <= 0) return 0;
  return (prev + 1) % count;
}

export function goPrevIndex(prev: number, count: number): number {
  if (count <= 0) return 0;
  return (prev - 1 + count) % count;
}

// Map an arrow key to a navigation action given the active language.
// LTR: ArrowRight -> next, ArrowLeft -> prev.
// RTL: ArrowRight -> prev, ArrowLeft -> next.
export function arrowKeyAction(key: string, isAr: boolean): 'next' | 'prev' | null {
  if (key === 'ArrowRight') return isAr ? 'prev' : 'next';
  if (key === 'ArrowLeft') return isAr ? 'next' : 'prev';
  return null;
}

// Map a horizontal drag delta to a navigation action.
// Returns null when the drag did not cross the swipe threshold.
export function swipeAction(delta: number, threshold: number): 'next' | 'prev' | null {
  if (Math.abs(delta) < threshold) return null;
  const swipeRight = delta > 0;
  // Swiping right (finger moves right) reveals the previous card.
  return swipeRight ? 'prev' : 'next';
}

// Shortest-path wrapped offset of index i from the active index.
export function computeDiff(i: number, active: number, count: number): number {
  if (count <= 0) return 0;
  let diff = i - active;
  if (diff > count / 2) diff -= count;
  if (diff < -count / 2) diff += count;
  return diff;
}

export interface DepthTransform {
  translateX: number;
  scale: number;
  opacity: number;
  zIndex: number;
}

// Visual transform for a card given its wrapped offset and language direction.
export function depthTransform(diff: number, isAr: boolean): DepthTransform {
  let translateX = 0;
  let scale = 1;
  let opacity = 1;
  let zIndex = 30;
  if (diff === -1) { translateX = isAr ? 55 : -55; scale = 0.86; opacity = 0.62; zIndex = 20; }
  else if (diff === 1) { translateX = isAr ? -55 : 55; scale = 0.86; opacity = 0.62; zIndex = 10; }
  else if (diff === -2) { translateX = isAr ? 95 : -95; scale = 0.72; opacity = 0.32; zIndex = 5; }
  else if (diff === 2) { translateX = isAr ? -95 : 95; scale = 0.72; opacity = 0.32; zIndex = 5; }
  else if (diff !== 0) { translateX = diff > 0 ? 120 : -120; scale = 0.6; opacity = 0; zIndex = 5; }
  return { translateX, scale, opacity, zIndex };
}

export function isActive(diff: number): boolean {
  return diff === 0;
}

export function isAdjacent(diff: number): boolean {
  return Math.abs(diff) === 1;
}

export function isFar(diff: number): boolean {
  return Math.abs(diff) >= 2;
}

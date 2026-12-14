import type { MotionProps } from 'motion/react';

/**
 * Shared storefront motion tokens.
 *
 * Everything here animates only compositor-friendly properties
 * (opacity, transform, clip-path) so scroll and hover stay smooth and
 * the layout never shifts. MotionConfig(reducedMotion="user") in App
 * turns the transform parts off for users who ask for less motion.
 */

export const LUX_EASE: [number, number, number, number] = [0.22, 1, 0.36, 1];

/** Calm fade with a short upward settle. */
export const riseIn: MotionProps = {
  initial: { opacity: 0, y: 14 },
  whileInView: { opacity: 1, y: 0 },
  viewport: { once: true, amount: 0.2 },
  transition: { duration: 0.55, ease: LUX_EASE },
};

/** Curtain wipe reveal for editorial and lookbook imagery. */
export const curtainIn: MotionProps = {
  initial: { clipPath: 'inset(0 0 16% 0)' },
  whileInView: { clipPath: 'inset(0 0 0% 0)' },
  viewport: { once: true, amount: 0.2 },
  transition: { duration: 0.75, ease: LUX_EASE },
};

/** Opacity only, for elements that already own their transform. */
export const fadeIn: MotionProps = {
  initial: { opacity: 0 },
  whileInView: { opacity: 1 },
  viewport: { once: true, amount: 0.2 },
  transition: { duration: 0.45, ease: 'easeOut' },
};

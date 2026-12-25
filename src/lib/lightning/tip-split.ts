/** Absorbs float error such as 100 * 0.29 = 28.999999999999996. */
const ROUNDING_TOLERANCE = 1e-9;

/**
 * Splits whole sats by fractions adding up to 1. Every part is rounded down and
 * the leftover goes to the largest share (the first one on a tie).
 */
export function splitTipAmount(totalSats: number, shares: number[]): number[] {
  const parts = shares.map((share) =>
    Math.floor(totalSats * share + ROUNDING_TOLERANCE),
  );
  const leftover = totalSats - parts.reduce((sum, part) => sum + part, 0);
  const largest = shares.indexOf(Math.max(...shares));
  return parts.map((part, i) => (i === largest ? part + leftover : part));
}

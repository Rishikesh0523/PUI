// Shared MIST <-> SUI formatting helpers. Use these everywhere a SUI amount is
// shown so the app displays a single, consistent, accurate number.

export const MIST_PER_SUI = 1_000_000_000;

/**
 * Format a MIST amount as a human-readable SUI string.
 *
 * Uses full MIST precision (9 decimals) and then trims trailing zeros, so:
 *   - a nonzero amount is NEVER rounded down to "0.000"
 *     (e.g. a 0.00001 SUI micro-blind shows as "0.00001", not "0.000"),
 *   - round amounts stay clean (15_000_000 -> "0.015", 1_000_000_000 -> "1").
 *
 * Accepts numbers, numeric strings, bigint, null or undefined.
 */
export function formatSui(mist: number | string | bigint | null | undefined): string {
  const n = typeof mist === 'bigint' ? Number(mist) : Number(mist);
  if (!Number.isFinite(n) || n === 0) return '0';

  const sui = n / MIST_PER_SUI;
  // toFixed(9) is exact at MIST granularity; trim trailing zeros / dot.
  let str = sui.toFixed(9);
  if (str.includes('.')) {
    str = str.replace(/0+$/, '').replace(/\.$/, '');
  }
  return str;
}

/** Convenience: format a MIST amount with the " SUI" suffix. */
export function formatSuiWithUnit(mist: number | string | bigint | null | undefined): string {
  return `${formatSui(mist)} SUI`;
}

/** Convert a SUI amount (possibly fractional) to an integer MIST amount. */
export function suiToMist(sui: number | string): number {
  const n = Number(sui);
  if (!Number.isFinite(n)) return 0;
  return Math.round(n * MIST_PER_SUI);
}

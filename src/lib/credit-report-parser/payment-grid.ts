import type { MonthCell, PayStatus } from "./coordinates";

/** Conservative consensus over the fixed sample positions, including neutral and missing pixels. */
export function choosePaymentStatus(samples: readonly (PayStatus | null)[]): PayStatus | null {
  if (samples.length !== 20) return null;
  const votes = new Map<PayStatus, number>();
  for (const status of samples) {
    if (status) votes.set(status, (votes.get(status) ?? 0) + 1);
  }
  const winner = [...votes.entries()].find(([, count]) => count > samples.length / 2);
  return winner?.[0] ?? null;
}

/**
 * This checks only observed geometry and classification coverage.
 * An absent history or a blank/ambiguous cell is not a verified on-time payment.
 */
export function hasCompleteObservedHistory(cells: readonly MonthCell[] | null): boolean {
  if (!cells?.length) return false;
  const months = new Set<string>();
  for (const cell of cells) {
    if (!/^\d{4}-(?:0[1-9]|1[0-2])$/.test(cell.month) || cell.status === null)
      return false;
    if (months.has(cell.month)) return false;
    months.add(cell.month);
  }
  return true;
}

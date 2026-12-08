import type { ParseResult } from "./credit-report-parser/types";
import { reportFundingEvidence } from "./report-funding-evidence";
import type { QuickProduct } from "./quick-report-recommendations";

type Range = {
  min: number;
  max: number;
  basis: string;
  publishedBoundsApplied: boolean;
};

/**
 * Unvalidated planning scenario, not a prediction of lender approval or capacity.
 * Use observed personally owned revolving limits, not an arbitrary score multiplier.
 * Each bureau stays independent; never sum the same account across bureaus.
 */
export function reportPlanningRange(
  report: ParseResult,
  product: QuickProduct,
  now: Date,
  conflict: boolean,
): Range | null {
  const date = report.reportDate;
  if (
    conflict ||
    !date ||
    !/^\d{4}-\d{2}-\d{2}$/.test(date) ||
    !Number.isFinite(Date.parse(date)) ||
    new Date(date).toISOString().slice(0, 10) !== date ||
    Date.parse(date) > now.getTime() ||
    now.getTime() - Date.parse(date) > 90 * 86_400_000 ||
    report.ocrUsed ||
    !report.hasTextLayer ||
    report.diagnostics?.geometryRetry === "conflict" ||
    ["unreadable", "awaiting_manual_entry"].includes(report.status) ||
    !["credit_card", "personal_line_of_credit"].includes(product.product_type) ||
    product.amount_kind !== "credit_limit"
  )
    return null;

  const limits = report.tradelines
    .filter(
      (account) =>
        !account.needsReview &&
        account.isOpen === true &&
        account.accountType === "revolving" &&
        account.metadata?.ownership === "individual" &&
        !account.isCollection &&
        !account.isChargeoff &&
        account.creditLimit != null &&
        Number.isFinite(account.creditLimit) &&
        account.creditLimit > 0,
    )
    .map((account) => account.creditLimit!);
  if (!limits.length) return null;
  // Extrema are not affected by cross-bureau duplicates.
  const min = Math.min(...limits);
  const max = Math.max(...limits);
  const published = reportFundingEvidence(product, now).catalogBounds;
  const low = published ? Math.max(min, published.min) : min;
  const high = published ? Math.min(max, published.max) : max;
  if (low > high) return null;
  return {
    min: low,
    max: high,
    basis: "Observed open individual revolving limits; no lender-specific prediction.",
    publishedBoundsApplied: published != null,
  };
}

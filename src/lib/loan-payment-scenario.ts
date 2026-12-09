import { currentCatalogPlanningBounds, offerOnlyFundingContext } from "./report-funding-evidence";
import type { QuickProduct } from "./quick-report-recommendations";

/** Fixed-rate, fully amortizing principal scenario. No credit or approval inference. */
export function principalForPayment(payment: number, apr: number, months: number): number | null {
  if (
    !Number.isFinite(payment) ||
    payment <= 0 ||
    !Number.isFinite(apr) ||
    apr < 0 ||
    apr > 100 ||
    !Number.isInteger(months) ||
    months < 1 ||
    months > 360
  )
    return null;
  const rate = apr / 1200;
  const principal =
    rate === 0 ? payment * months : (payment * -Math.expm1(-months * Math.log1p(rate))) / rate;
  return Number.isFinite(principal) ? Math.floor(principal) : null;
}

/** Compares a user-selected payment scenario only with current advertised product bounds.
 * Never returns an individual offer or assumes the lender actually offers the chosen rate/term.
 */
export function loanBudgetComparison(product: QuickProduct, principal: number, now: Date) {
  if (
    !["personal_loan", "business_loan"].includes(product.product_type) ||
    product.amount_kind !== "loan_cash" ||
    offerOnlyFundingContext(product.id) ||
    !Number.isFinite(principal) ||
    principal <= 0
  )
    return null;
  const { bounds } = currentCatalogPlanningBounds(product, now);
  if (!bounds || bounds.min == null || bounds.max == null) return null;
  return {
    catalogMin: bounds.min,
    catalogMax: bounds.max,
    scenarioMaximum: principal >= bounds.min ? Math.min(principal, bounds.max) : null,
  };
}

import type { QuickProduct } from "./quick-report-recommendations";
import { currentCatalogPlanningBounds, offerOnlyFundingContext } from "./report-funding-evidence";
import { personalLoanTypicalComparison } from "./funding-amount-references";
import { productResearchContext } from "./research-context";
import type { reportPlanningRange } from "./report-planning-range";

type History = ReturnType<typeof reportPlanningRange>;

type Basis =
  | "historical_and_typical"
  | "applicant_history"
  | "reported_typical"
  | "published_bounds"
  | "offer_only"
  | "conflicting_references"
  | "reported_condition_conflict"
  | "context_only"
  | "unknown";

/** An ordinal measure of planning evidence, never an approval score. */
export function researchPlanning(
  product: QuickProduct,
  history: History,
  now: Date,
  conflict: boolean,
) {
  const context = productResearchContext(product);
  const bounds = currentCatalogPlanningBounds(product, now).bounds;
  const typical = personalLoanTypicalComparison(product, history, now);
  const offer = offerOnlyFundingContext(product.id);
  const base = {
    basis: "unknown" as Basis,
    range: null as { min: number | null; max: number | null } | null,
    priority: 0,
    individualized: false,
    source: null as string | null,
    referenceCount: context?.sources.length ?? 0,
    approvalProbability: null,
  };
  if (conflict) return { ...base, basis: "reported_condition_conflict" as const };
  if (offer)
    return { ...base, basis: "offer_only" as const, range: bounds, source: offer.source };
  if (history && typical) {
    if (!typical.overlap)
      return { ...base, basis: "conflicting_references" as const, source: typical.source };
    return {
      ...base,
      basis: "historical_and_typical" as const,
      range: typical.overlap,
      priority: 3,
      individualized: true,
      source: typical.source,
    };
  }
  if (history)
    return {
      ...base,
      basis: "applicant_history" as const,
      range: { min: history.min, max: history.max },
      priority: 2,
      individualized: true,
    };
  if (typical) {
    const min = Math.max(typical.min, bounds?.min ?? typical.min);
    const max = Math.min(typical.max, bounds?.max ?? typical.max);
    if (min > max)
      return { ...base, basis: "conflicting_references" as const, source: typical.source };
    return {
      ...base,
      basis: "reported_typical" as const,
      range: { min, max },
      priority: 1,
      source: typical.source,
    };
  }
  if (bounds)
    return {
      ...base,
      basis: "published_bounds" as const,
      range: { min: bounds.min, max: bounds.max },
      source: bounds.source,
    };
  return { ...base, basis: context ? ("context_only" as const) : ("unknown" as const) };
}

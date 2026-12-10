import data from "./noncard-reference-snapshot.json";
import { currentCatalogPlanningBounds, offerOnlyFundingContext } from "./report-funding-evidence";
import { storedReferenceFreshness } from "./stored-credit-reference";
import type { QuickProduct } from "./quick-report-recommendations";
import type { StoredResearchCandidate } from "./pending-research";
import type { reportPlanningRange } from "./report-planning-range";

type History = ReturnType<typeof reportPlanningRange>;
type Reference = (typeof data.sources)[keyof typeof data.sources][number];
const sources: Readonly<Record<string, Reference[]>> = data.sources;

/** Compare only like-for-like product bounds with the already-supported historical target.
 * Mixed portfolio and origination figures remain descriptive; no approval inference.
 */
export function noncardPlanningContext(
  product: QuickProduct,
  history: History,
  now: Date,
  conflict: boolean,
  notes: readonly StoredResearchCandidate[] = [],
) {
  const cash = ["personal_loan", "business_loan"].includes(product.product_type);
  const line = ["personal_line_of_credit", "business_line_of_credit"].includes(
    product.product_type,
  );
  if ((!cash && !line) || product.amount_kind !== (cash ? "loan_cash" : "credit_limit"))
    return null;
  if (offerOnlyFundingContext(product.id)) return null;
  const target = !conflict && history ? history.planningTarget : null;
  const entry = data.products.find(
    (row) => row.id === product.id && row.type === product.product_type,
  );
  const points = (entry?.refs ?? [])
    .flatMap((key) => sources[key] ?? [])
    .filter((point) => {
      const date = Date.parse(point.date);
      return Number.isFinite(date) && date <= now.getTime();
    });
  const bounds = currentCatalogPlanningBounds(product, now).bounds;
  const retainedCap = notes.find(
    (note) =>
      product.id === "4f83773c-0064-468c-a89e-8281907f9975" &&
      product.product_type === "personal_line_of_credit" &&
      note.product_id === product.id &&
      note.seed_key === "americu-2026-personal-line-pricing" &&
      note.source_url === "https://www.americu.org/current-rates/" &&
      note.criterion ===
        "Marketed unsecured personal line up to $5,000; terms depend on credit history and credit approval." &&
      note.review_status === "kept_as_note" &&
      note.evidence_status === "primary_source_pending_owner" &&
      Date.parse(note.verified_on) <= now.getTime() &&
      storedReferenceFreshness(note, now) === "within_review_window",
  );
  const cap = retainedCap
    ? { amount: 5000, date: retainedCap.verified_on, source: retainedCap.source_url }
    : null;
  return {
    target,
    businessProxy: product.product_type.startsWith("business_") && target != null,
    points,
    cap,
    capComparison: cap && target != null ? (target > cap.amount ? "above" : "at_or_below") : null,
    bounds,
    approvalProbability: null,
    estimatedFundingAmount: null,
  };
}

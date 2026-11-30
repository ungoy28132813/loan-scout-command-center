import type { reportEstimationPresentation } from "./report-estimation-integration";
import type { creditCompatibility } from "./report-only-screening";

export type RecommendationOrder = "evidence" | "approval" | "funding";
type Estimate = ReturnType<typeof reportEstimationPresentation>;
type Row = {
  product: { id: string; product_type: string };
  compatibility: ReturnType<typeof creditCompatibility>;
  estimation?: Estimate;
};
type Ranked<T extends Row> = { row: T; rank: number; tied: boolean };

function released(row: Row) {
  const estimate = row.estimation;
  if (
    row.compatibility.group !== 0 ||
    row.compatibility.unmet.length ||
    estimate?.status !== "released_model" ||
    !estimate.release
  )
    return null;
  return estimate;
}

function approval(row: Row): number | null {
  const value = released(row)?.approvalProbability;
  return value != null && Number.isFinite(value) && value >= 0 && value <= 1 ? value : null;
}

function amountKind(row: Row): "loan_cash" | "credit_limit" | null {
  switch (row.product.product_type) {
    case "personal_loan":
    case "business_loan":
      return "loan_cash";
    case "credit_card":
    case "business_credit_card":
    case "business_line_of_credit":
      return "credit_limit";
    default:
      return null;
  }
}

function funding(row: Row) {
  const estimate = released(row);
  const kind = amountKind(row);
  const value =
    kind === "loan_cash"
      ? estimate?.estimatedLoanAmount
      : kind === "credit_limit"
        ? estimate?.estimatedCreditLimit
        : null;
  if (
    approval(row) == null ||
    !value ||
    ![value.lower, value.median, value.upper].every((n) => Number.isFinite(n) && n > 0) ||
    value.lower > value.median ||
    value.median > value.upper
  )
    return null;
  return value.median;
}

/** Display order only: preserve original evidence ranks and never promote an
 * unsupported product. Missing estimates sort last, not as zero. Funding is
 * comparable only within a single product type, not across cash and credit lines.
 */
export function recommendationOrdering<T extends Row>(
  shortlist: readonly Ranked<T>[],
  order: RecommendationOrder,
) {
  const approvalCount = shortlist.filter(({ row }) => approval(row) != null).length;
  const fundingCount = shortlist.filter(({ row }) => funding(row) != null).length;
  const fundingComparable =
    shortlist.length > 0 &&
    new Set(shortlist.map(({ row }) => row.product.product_type)).size === 1;
  const canOrderApproval = approvalCount > 0;
  const canOrderFunding = fundingComparable && fundingCount > 0;
  const appliedOrder =
    (order === "approval" && canOrderApproval) || (order === "funding" && canOrderFunding)
      ? order
      : "evidence";
  const ordered = [...shortlist];
  if (appliedOrder !== "evidence") {
    const metric = appliedOrder === "approval" ? approval : funding;
    ordered.sort((a, b) => {
      const av = metric(a.row);
      const bv = metric(b.row);
      if (av == null && bv != null) return 1;
      if (av != null && bv == null) return -1;
      return (
        (bv ?? 0) - (av ?? 0) || a.rank - b.rank || a.row.product.id.localeCompare(b.row.product.id)
      );
    });
  }
  return { ordered, appliedOrder, approvalCount, fundingCount, canOrderApproval, canOrderFunding };
}

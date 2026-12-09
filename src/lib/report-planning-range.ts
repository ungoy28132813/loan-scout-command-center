import type { ParseResult } from "./credit-report-parser/types";
import { currentCatalogPlanningBounds, offerOnlyFundingContext } from "./report-funding-evidence";
import type { QuickProduct } from "./quick-report-recommendations";
import type { StoredResearchCandidate } from "./pending-research";
import { storedReferenceFreshness } from "./stored-credit-reference";

type Range = {
  min: number;
  max: number;
  basis: string;
  publishedBoundsApplied: boolean;
  observationCount: number;
  historicalMin: number;
  historicalMax: number;
  planningTarget: number;
};

function personalGuaranteeContext(
  product: QuickProduct,
  notes: readonly StoredResearchCandidate[],
  now: Date,
) {
  return notes.some(
    (note) =>
      note.product_id === product.id &&
      ["kept_as_note", "approved_active"].includes(note.review_status) &&
      note.evidence_status === "primary_source_pending_owner" &&
      storedReferenceFreshness(note, now) === "within_review_window" &&
      ((note.rule_key === "requires_personal_guarantee" &&
        Number(note.threshold) === 1 &&
        /personal guarantee.*required/i.test(note.criterion)) ||
        (note.seed_key === "wf-businessline-typical-fico" &&
          note.product_id === "759d5708-4705-4494-97cb-0b847876e520" &&
          note.source_url === "https://www.wellsfargo.com/biz/business-credit/lines-of-credit/" &&
          note.criterion === "Typical guarantor FICO score is 680 or more.") ||
        (note.criterion === "Personal FICO above 700 is typically required." &&
          ((note.seed_key === "bofa-term-typical-fico" &&
            note.product_id === "9f1a6690-4a9c-419f-8cc6-24765690f6d0" &&
            note.source_url ===
              "https://business.bankofamerica.com/en/business-loans/unsecured-loan") ||
            (note.seed_key === "bofa-unsecured-line-typical-fico" &&
              note.product_id === "d977add7-50f8-4e22-9fea-7f3045f3a867" &&
              note.source_url ===
                "https://business.bankofamerica.com/en/business-loans/unsecured-line-of-credit")))),
  );
}

/** Historical amount analogs for planning only, not approval or repayment capacity. */
export function reportPlanningRange(
  report: ParseResult,
  product: QuickProduct,
  now: Date,
  conflict: boolean,
  notes: readonly StoredResearchCandidate[] = [],
): Range | null {
  if (offerOnlyFundingContext(product.id)) return null;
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
    ["unreadable", "awaiting_manual_entry"].includes(report.status)
  )
    return null;
  const business = ["business_credit_card", "business_line_of_credit", "business_loan"].includes(
    product.product_type,
  );
  if (business && !personalGuaranteeContext(product, notes, now)) return null;
  const cash = ["personal_loan", "business_loan"].includes(product.product_type);
  const revolving = [
    "credit_card",
    "personal_line_of_credit",
    "business_credit_card",
    "business_line_of_credit",
  ].includes(product.product_type);
  if ((!cash && !revolving) || product.amount_kind !== (cash ? "loan_cash" : "credit_limit"))
    return null;
  const amounts = report.tradelines
    .filter(
      (account) =>
        !account.needsReview &&
        account.metadata?.ownership === "individual" &&
        !account.isCollection &&
        !account.isChargeoff,
    )
    .flatMap((account) => {
      if (cash) {
        const amount = account.metadata?.unsecuredLoanHighBalance;
        const page = account.metadata?.unsecuredLoanHighBalancePage;
        return amount != null && page != null && page > 0 && page <= report.pageCount
          ? [{ account, amount }]
          : [];
      }
      return account.isOpen === true &&
        account.accountType === "revolving" &&
        account.creditLimit != null
        ? [{ account, amount: account.creditLimit }]
        : [];
    })
    .filter(({ amount }) => Number.isFinite(amount) && amount > 0);
  const partialAmounts =
    revolving && report.diagnostics?.geometryRetry === "agreement"
      ? report.tradelines
          .filter(
            (account) =>
              account.needsReview &&
              account.isOpen === true &&
              account.accountType === "revolving" &&
              !account.isCollection &&
              !account.isChargeoff &&
              report.diagnostics?.accountPopulation?.some(
                (row) => row.bureau === account.bureau && row.mismatch,
              ),
          )
          .flatMap((account) => {
            const amount = account.partialPlanningLimit;
            return amount != null && Number.isFinite(amount) && amount > 0
              ? [{ account, amount }]
              : [];
          })
      : [];
  // One observation per reconciled account, never one vote per bureau.
  // Use the lower documented amount if bureau readings differ.
  const byAccount = new Map<string, number>();
  for (const { account, amount } of [...amounts, ...partialAmounts]) {
    const key = account.reconcileKey;
    if (!key) continue;
    byAccount.set(key, Math.min(byAccount.get(key) ?? amount, amount));
  }
  const observed = [...byAccount.values()].sort((a, b) => a - b);
  if (!observed.length) return null;
  const representative = observed.length >= 4;
  const percentile = (p: number) => observed[Math.ceil(observed.length * p) - 1]!;
  const historicalMin = observed[0]!;
  const historicalMax = observed[observed.length - 1]!;
  const min = representative ? percentile(0.25) : historicalMin;
  const max = representative ? percentile(0.75) : historicalMax;
  const published = currentCatalogPlanningBounds(product, now).bounds;
  const low = published?.min != null ? Math.max(min, published.min) : min;
  const high = published?.max != null ? Math.min(max, published.max) : max;
  if (low > high) return null;
  const middle = Math.floor(observed.length / 2);
  const median =
    observed.length % 2 ? observed[middle]! : (observed[middle - 1]! + observed[middle]!) / 2;
  const planningTarget = Math.max(low, Math.min(high, Math.round(median / 500) * 500));
  const method = representative
    ? `Middle 50% of ${observed.length} distinct historical accounts (nearest-rank quartiles).`
    : `Full observed range from ${observed.length} distinct historical accounts; small sample.`;
  const basis = cash
    ? "Historical unsecured personal loan high balances, not repayment capacity."
    : partialAmounts.length
      ? "Partial report: observed open individual revolving limits only. Account population is incomplete; not total credit, an approval estimate or a lender-specific prediction."
      : "Observed open individual revolving limits; no lender-specific prediction.";
  return {
    min: low,
    max: high,
    basis: business
      ? `Conditional personal-credit proxy only. ${method} ${basis} Business revenue and funding capacity unknown.`
      : `${method} ${basis}`,
    publishedBoundsApplied: published != null,
    observationCount: observed.length,
    historicalMin,
    historicalMax,
    planningTarget,
  };
}

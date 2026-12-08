import type { ParseResult } from "./credit-report-parser/types";
import { reportFundingEvidence } from "./report-funding-evidence";
import type { QuickProduct } from "./quick-report-recommendations";
import type { StoredResearchCandidate } from "./pending-research";
import { storedReferenceFreshness } from "./stored-credit-reference";

type Range = {
  min: number;
  max: number;
  basis: string;
  publishedBoundsApplied: boolean;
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
          note.criterion === "Typical guarantor FICO score is 680 or more.") ||
        (["bofa-term-typical-fico", "bofa-unsecured-line-typical-fico"].includes(note.seed_key) &&
          note.criterion === "Personal FICO above 700 is typically required.")),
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
  if (
    (!cash && !revolving) ||
    product.amount_kind !== (cash ? "loan_cash" : "credit_limit")
  )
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
          ? [amount]
          : [];
      }
      return account.isOpen === true &&
        account.accountType === "revolving" &&
        account.creditLimit != null
        ? [account.creditLimit]
        : [];
    })
    .filter((amount) => Number.isFinite(amount) && amount > 0);
  if (!amounts.length) return null;
  const min = Math.min(...amounts);
  const max = Math.max(...amounts);
  const published = reportFundingEvidence(product, now).catalogBounds;
  const low = published ? Math.max(min, published.min) : min;
  const high = published ? Math.min(max, published.max) : max;
  if (low > high) return null;
  const basis = cash
    ? "Historical unsecured personal loan high balances, not repayment capacity."
    : "Observed open individual revolving limits; no lender-specific prediction.";
  return {
    min: low,
    max: high,
    basis: business
      ? `Conditional personal-credit proxy only. ${basis} Business revenue and funding capacity unknown.`
      : basis,
    publishedBoundsApplied: published != null,
  };
}

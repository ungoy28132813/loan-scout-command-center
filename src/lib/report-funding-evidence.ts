interface CatalogAmountFields {
  product_type: string;
  amount_kind: string;
  published_min_amount: number | null;
  published_max_amount: number | null;
  official_url: string | null;
  source_verified_on: string | null;
}

/** Catalog marketing bounds only; never an applicant-specific offer or approval prediction. */
export function reportFundingEvidence(product: CatalogAmountFields, now: Date) {
  const kind = ["personal_loan", "business_loan"].includes(product.product_type)
    ? "loan_cash"
    : ["credit_card", "business_credit_card", "business_line_of_credit"].includes(
          product.product_type,
        )
      ? "credit_limit"
      : null;
  const min = product.published_min_amount;
  const max = product.published_max_amount;
  const date = product.source_verified_on ?? "";
  const time = Date.parse(date);
  const validDate =
    /^\d{4}-\d{2}-\d{2}$/.test(date) &&
    Number.isFinite(time) &&
    time <= now.getTime() &&
    new Date(time).toISOString().slice(0, 10) === date &&
    now.getTime() - time <= 90 * 86_400_000;
  const source = product.official_url;
  const bounds =
    kind &&
    product.amount_kind === kind &&
    min != null &&
    max != null &&
    Number.isFinite(min) &&
    Number.isFinite(max) &&
    min > 0 &&
    max >= min &&
    validDate &&
    source?.startsWith("https://")
      ? { min, max, source, catalogVerifiedOn: date }
      : null;
  return {
    kind,
    catalogBounds: bounds,
    approvalProbability: null,
    estimatedCreditLimit: null,
    suggestedLoanRequest: null,
  };
}

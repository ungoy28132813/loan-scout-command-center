/** These exact catalog products require information not present in a credit report. */
export function offerOnlyFundingContext(productId: string) {
  if (productId === "daf0645a-23c0-40eb-98dd-27ca3be363ae") {
    return {
      explanation:
        "Deposit-history decision. Confirm membership, direct deposits and any outstanding Quick Cash loan with AmeriCU. Advertised amounts are not an individual offer.",
      source: "https://www.americu.org/quickcash/",
    };
  }
  if (productId === "136335d3-b978-4a6a-ac59-b06fa6c16117") {
    return {
      explanation:
        "Existing-card cash conversion only. Confirm an eligible offer (minimum $500) and available credit with Chase. Maximum is offer-specific; no additional credit capacity.",
      source: "https://www.chase.com/personal/credit-cards/mychaseloan",
    };
  }
  return null;
}

interface CatalogAmountFields {
  product_type: string;
  amount_kind: string;
  published_min_amount: number | null;
  published_max_amount: number | null;
  official_url: string | null;
  source_verified_on: string | null;
}

/** Current catalog endpoints, including a documented one-sided limit. */
export function currentCatalogPlanningBounds(product: CatalogAmountFields, now: Date) {
  const kind = ["personal_loan", "business_loan"].includes(product.product_type)
    ? "loan_cash"
    : [
          "credit_card",
          "business_credit_card",
          "business_line_of_credit",
          "personal_line_of_credit",
        ].includes(product.product_type)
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
    (min != null || max != null) &&
    (min == null || (Number.isFinite(min) && min > 0)) &&
    (max == null || (Number.isFinite(max) && max > 0)) &&
    (min == null || max == null || max >= min) &&
    validDate &&
    source?.startsWith("https://")
      ? { min, max, source, catalogVerifiedOn: date }
      : null;
  return { kind, bounds };
}

/** Catalog marketing bounds only; never an applicant-specific offer or approval prediction. */
export function reportFundingEvidence(product: CatalogAmountFields, now: Date) {
  const { kind, bounds } = currentCatalogPlanningBounds(product, now);
  const catalogBounds =
    bounds && bounds.min != null && bounds.max != null
      ? { ...bounds, min: bounds.min, max: bounds.max }
      : null;
  return {
    kind,
    catalogBounds,
    approvalProbability: null,
    estimatedCreditLimit: null,
    suggestedLoanRequest: null,
  };
}

/** Stored catalog references for exploration, not a new offer or current policy.
 * A missing endpoint stays unknown. Never substitute another product's amounts.
 */
export function storedFundingReference(product: CatalogAmountFields, now: Date) {
  const evidence = reportFundingEvidence(product, now);
  if (!evidence.kind || evidence.kind !== product.amount_kind) return null;
  const positive = (value: number | null) =>
    value != null && Number.isFinite(value) && value > 0 ? value : null;
  const min = positive(product.published_min_amount);
  const max = positive(product.published_max_amount);
  if (
    (product.published_min_amount != null && min == null) ||
    (product.published_max_amount != null && max == null) ||
    (min == null && max == null) ||
    (min != null && max != null && min > max)
  )
    return null;
  const checked = product.source_verified_on;
  const validChecked =
    checked != null &&
    /^\d{4}-\d{2}-\d{2}$/.test(checked) &&
    Number.isFinite(Date.parse(checked)) &&
    new Date(checked).toISOString().slice(0, 10) === checked &&
    Date.parse(checked) <= now.getTime();
  return {
    min,
    max,
    source: product.official_url,
    checked: validChecked ? checked : null,
    currentCompleteRange: evidence.catalogBounds != null,
  };
}

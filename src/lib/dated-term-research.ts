import { isOfficialProductUrl, researchIsStale, validHttpsUrl } from "./lender-research";

export interface DatedTermLead {
  productId: string;
  sourceUrl: string;
  title: string;
  locator: string;
  scope: string;
  publication: string;
  asOf: string;
  checkedOn: string;
  minMonths: number;
  maxMonths: number;
  /** Exact options when independently documented; never infer all intermediate integers. */
  options?: readonly number[];
  excerpt: string;
  limitation: string;
}

/** Public, dated marketing disclosures, not eligibility, offers, or applied product fields. */
export const DATED_TERM_LEADS: readonly DatedTermLead[] = [
  {
    productId: "8f8fa2ae-17c0-42ec-a211-ddfc00f69686",
    sourceUrl:
      "https://www.prosper.com/blog/prosper-expands-personal-loan-repayment-terms-to-six-years",
    title: "Prosper Expands Personal Loan Repayment Terms to Six Years",
    locator: "July 7, 2026 marketplace announcement",
    scope: "General Prosper personal loan marketplace, not the separate Note Channel",
    publication: "Published 2026-07-07",
    asOf: "2026-07-07",
    checkedOn: "2026-12-01",
    minMonths: 24,
    maxMonths: 72,
    options: [24, 36, 48, 60, 72],
    excerpt: "Term options of 2, 3, 4, 5, or 6 years.",
    limitation:
      "Advertised options only. Confirm the exact offered term and interest rate; APR may include origination fees.",
  },
  {
    productId: "88a93b69-7b1b-46bc-862d-0580079fe1f7",
    sourceUrl: "https://www.sofi.com/sofi-vs-happen-personal-loans/",
    title: "SoFi vs Happen Personal Loans: Compare Rates, Fees, and Features",
    locator: "SoFi Personal Loans Overview",
    scope: "SoFi unsecured consumer personal loans, not business working capital",
    publication: "Updated 2026-11-27",
    asOf: "2026-11-27",
    checkedOn: "2026-12-01",
    minMonths: 24,
    maxMonths: 84,
    excerpt: "Repayment terms ranging between two and seven years.",
    limitation:
      "Published endpoints do not establish every intervening term or applicant-specific repayment options.",
  },
  {
    productId: "bb9e3830-ecf1-4bd8-924d-28ddafecaefe",
    sourceUrl: "https://www.wellsfargo.com/personal-loans/learn/how-to-lower-personal-loan-rate/",
    title: "How to lower your personal loan rate and total cost",
    locator: "Published October 2026; fixed-rate personal loan product reference",
    scope: "Wells Fargo personal loan product, subject to amount-specific terms",
    publication: "Published October 2026; exact day not stated",
    // Conservative earliest bound for month-only publication, not a claimed exact date.
    asOf: "2026-10-01",
    checkedOn: "2026-12-01",
    minMonths: 12,
    maxMonths: 84,
    excerpt: "Fixed-rate personal loans with terms from 12 to 84 months.",
    limitation:
      "October 1 is a conservative freshness bound, not an exact publication day. Loan amount limits term availability.",
  },
];

export function datedTermLead(
  product: { id: string; official_url: string | null; product_type: string },
  now = new Date(),
): DatedTermLead | undefined {
  if (product.product_type !== "personal_loan" || !product.official_url) return undefined;
  return DATED_TERM_LEADS.find(
    (lead) =>
      lead.productId === product.id &&
      isOfficialProductUrl(product.official_url!, lead.sourceUrl) &&
      !researchIsStale(lead.asOf, now) &&
      !researchIsStale(lead.checkedOn, now),
  );
}

export function validateResearchMetadata(input: {
  sourceUrl: string;
  officialUrl: string | null;
  tier: string;
  checked: string;
  effective: string;
  version: string;
  termMin: string;
  termMax: string;
  termAsOf: string;
  aprMin: string;
  aprMax: string;
  aprAsOf: string;
  min: string;
  max: string;
  now?: Date;
}): string | null {
  const now = input.now ?? new Date();
  if (!validHttpsUrl(input.sourceUrl)) return "Use a credential-free HTTPS source.";
  if (
    input.tier === "official_primary" &&
    (!input.officialUrl || !isOfficialProductUrl(input.officialUrl, input.sourceUrl))
  )
    return "Official evidence must belong to this product website.";
  if (researchIsStale(input.checked, now))
    return "Source check date is invalid or requires review.";
  if (input.effective && researchIsStale(input.effective, now))
    return "Effective date is invalid, future-dated or outside the review window.";
  const pairs = [
    [input.min, input.max, 0, 1_000_000_000, false],
    [input.aprMin, input.aprMax, 0, 100, false],
    [input.termMin, input.termMax, 1, 1200, true],
  ] as const;
  for (const [low, high, min, max, integer] of pairs) {
    if (!low && !high) continue;
    if (!low || !high) return "Provide both endpoints from the same source, not a partial range.";
    const values = [Number(low), Number(high)];
    if (
      values.some(
        (value) =>
          !Number.isFinite(value) ||
          value < min ||
          value > max ||
          (integer && !Number.isInteger(value)),
      ) ||
      values[0]! > values[1]!
    )
      return "Source range is invalid.";
  }
  if (input.termMin || input.termMax) {
    if (!input.version.trim() || researchIsStale(input.termAsOf, now))
      return "Terms require a dated, current source version and an explicit term as-of date.";
  }
  if (input.aprMin || input.aprMax) {
    if (!input.version.trim() || researchIsStale(input.aprAsOf, now))
      return "APR requires a dated, current source version and an explicit APR as-of date.";
  }
  return null;
}

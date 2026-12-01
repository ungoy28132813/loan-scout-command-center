export interface PreparationNote {
  seed: string;
  product: string;
  source: string;
  phase: "Application" | "Funding" | "Program review" | "Request planning";
  action: string;
  limitation: string;
}

export const PREPARATION_NOTES: readonly PreparationNote[] = [
  {
    seed: "bestegg-2025-11-repeat-loan-combined-balance",
    product: "bd4f1265-001b-457a-b2e9-03838b7f0965",
    source:
      "https://support.bestegg.com/hc/en-us/articles/30054448901275-How-can-I-add-additional-funds-to-my-current-loan",
    phase: "Request planning",
    action:
      "Ask Best Egg to confirm which balances count toward the $100,000 combined-balance limit and whether the requested loan is included. Use current lender records, not report balances alone.",
    limitation:
      "The timing and precise balance definition are unresolved. Do not infer a maximum new loan.",
  },
  {
    seed: "amex_personal_20261023_repeat",
    product: "29086b08-f3dc-48b9-ba73-d2cf28a8dc9b",
    source: "https://www.americanexpress.com/en-us/banking/personal-loans/terms-and-conditions/",
    phase: "Application",
    action:
      "Verify whether a prior personal loan was accepted, the most recent agreement signing date, and a new pre-approved offer. Use completed days, not rounded months.",
    limitation: "The repeat-borrowing condition does not establish continuing eligibility.",
  },
  {
    seed: "dcu-2026-01-membership-opening",
    product: "cd46ee8c-b403-4ce6-a974-99279b5a385d",
    source:
      "https://www.dcu.org/financial-education-center/budgeting-saving/how-to-budget-for-unexpected-expenses.html",
    phase: "Funding",
    action:
      "Confirm DCU membership is established before opening the loan; if absent, review membership options with DCU.",
    limitation:
      "This is an account-opening prerequisite, not a minimum membership age or an application rejection rule.",
  },
  {
    seed: "nihfcu-personal-loan-membership-disbursement",
    product: "bb5508c1-ff0f-4edb-ab7c-2d19b9da03d3",
    source: "https://www.nihfcu.org/apply-for-loan/",
    phase: "Funding",
    action:
      "Confirm membership requirements with NIH FCU and establish any required membership before disbursement.",
    limitation:
      "The application page explicitly permits nonmembers to apply; membership is required at disbursement. The policy publication date is unknown.",
  },
  {
    seed: "nihfcu-personal-line-membership-disbursement",
    product: "859e7ec7-b257-4b95-aec2-826d81461e52",
    source: "https://www.nihfcu.org/apply-for-loan/",
    phase: "Funding",
    action: "Confirm NIH FCU membership requirements for opening this specific line of credit.",
    limitation:
      "The application notice explicitly lists the personal line of credit. Confirm disbursement details; the policy publication date is unknown.",
  },
  {
    seed: "firstcitizens-2026-10-sba-program-eligibility",
    product: "e88ff23b-ab75-4130-ad9c-36a87b327f42",
    source: "https://legacy.sba.gov/document/sop-50-10-lender-development-company-loan-programs",
    phase: "Program review",
    action:
      "Have a qualified SBA lender review program scope, business size, permissible activity, location, credit-elsewhere requirement and applicable exceptions under the current SOP.",
    limitation:
      "SBA program screening is separate from First Citizens' underwriting. Do not infer a universal one-year operating requirement from typical guidance.",
  },
  {
    seed: "truist-simple-official-revenue-cap",
    product: "3ab83a50-ba1e-4f56-8cec-18bc12c129ba",
    source: "https://www.truist.com/small-business/loans/simple-business-loan",
    phase: "Request planning",
    action:
      "Confirm unsecured channel, monthly gross revenue, operating age and nonprofit status. Compare the request with the conditional revenue cap; requests above $50,000 require additional asset verification.",
    limitation:
      "Undated disclosure; illustration only. A calculated cap is not an approved amount.",
  },
  {
    seed: "nfcu-gobiz-faq-membership-limit",
    product: "a3489c64-e3f8-4634-9e3c-beb97ac1bd90",
    source: "https://employeeinfo.navyfederal.org/content/nfo/en/home/services/business/faqs.html",
    phase: "Request planning",
    action:
      "Ask Navy Federal whether any membership-age limit applies. An older FAQ copy described a possible $5,000 cap for memberships under one year; the current public FAQ does not state that cap.",
    limitation:
      "Older undated guidance, not confirmed in the current public FAQ. Never use it as a current limit, denial, promised amount or minimum membership age.",
  },
  {
    seed: "prosper-2026-marketplace-us-bank-account",
    product: "8f8fa2ae-17c0-42ec-a211-ddfc00f69686",
    source:
      "https://www.sec.gov/Archives/edgar/data/1542574/000141626526000038/prospectus-september2026.htm",
    phase: "Application",
    action:
      "Confirm a U.S. bank account is available for borrower registration and that the designated deposit account can be verified before funding.",
    limitation:
      "Marketplace registration and funding only; do not transfer Note Channel score thresholds or collect account numbers.",
  },
  {
    seed: "prosper-2026-note-us-bank-account",
    product: "bcae0d72-ae30-4bec-8f61-b00d88055915",
    source:
      "https://www.sec.gov/Archives/edgar/data/1542574/000141626526000038/prospectus-september2026.htm",
    phase: "Funding",
    action:
      "Confirm the borrower has a U.S. bank account and can establish ownership of the designated deposit account before funding.",
    limitation:
      "Separate from Note Channel credit conditions; no account or routing number is collected.",
  },
  {
    seed: "prosper-2026-marketplace-restricted-proceeds",
    product: "8f8fa2ae-17c0-42ec-a211-ddfc00f69686",
    source:
      "https://www.sec.gov/Archives/edgar/data/1542574/000141626526000038/prospectus-september2026.htm",
    phase: "Application",
    action:
      "Review intended use against Prosper's published restrictions on securities, postsecondary education, illegal activity and gambling.",
    limitation: "Purpose review only; no eligibility or approval result is calculated.",
  },
  {
    seed: "huntington-2026-voice-application",
    product: "d60d6a80-23a2-453f-b42d-14d5ba30df48",
    source: "https://www.huntington.com/-/media/pdf/VoiceBusinessCreditCardESS.pdf?la=en",
    phase: "Application",
    action:
      "Have the business owner or authorized officer confirm authority to apply and prepare any financial statements Huntington requests.",
    limitation:
      "November 2026 disclosure; credit report authorization is not a specified bureau, pull type or minimum score.",
  },
  {
    seed: "happymoney-active-delinquency-reference-20261130",
    product: "e74ec2bc-8d71-43da-997b-9a848c615c38",
    source: "https://happymoney.com/getting-approved",
    phase: "Application",
    action:
      "Review any current delinquencies for accuracy and discuss the lender's recommendation to resolve them before applying.",
    limitation: "Zero is described as ideal, not a hard cutoff. The publication date is unknown.",
  },
  {
    seed: "keybank-personal-states",
    product: "952a4995-75ef-433c-ae4d-99e8e29cd367",
    source: "https://www.key.com/personal/loans-lines/unsecured-personal-loan.html",
    phase: "Application",
    action:
      "Confirm that the current personal-loan offer is available in the applicant's state directly with KeyBank.",
    limitation:
      "The retained state list is undated; do not infer availability or denial from a location alone.",
  },
  {
    seed: "keybank-preferred-line-official-residency",
    product: "0512d19e-e6bd-4157-9c09-0a8bce9927b1",
    source: "https://www.key.com/personal/loans-lines/personal-line-of-credit.html",
    phase: "Application",
    action:
      "Confirm current state availability and whether the chosen application route requires an existing KeyBank relationship.",
    limitation:
      "The eligibility policy date is unknown; an online-channel prerequisite is not a universal branch requirement.",
  },
  {
    seed: "chase-bloc-primary-revenue-2026-11",
    product: "b9ebb396-2b8c-41f5-b660-679bc9cc7df0",
    source: "https://www.chase.com/business/support/banking/bloc-faqs",
    phase: "Application",
    action:
      "Prepare the last fiscal year's business revenue and ask Chase which standard or relationship-managed criteria apply.",
    limitation:
      "The $100,000 figure is standard-channel guidance with exceptions; the policy date is unknown.",
  },
  {
    seed: "chase-term-primary-revenue-2026-11",
    product: "4bb750ae-5a90-49f4-9d16-0b666b263a1e",
    source: "https://www.chase.com/business/banking/loans",
    phase: "Application",
    action:
      "Prepare business revenue records and confirm the exact term-loan program with a Chase banker.",
    limitation:
      "The $100,000 standard figure does not establish a universal exclusion; the policy date is unknown.",
  },
  {
    seed: "nfcu-gobiz-membership-card-count-20261130",
    product: "a3489c64-e3f8-4634-9e3c-beb97ac1bd90",
    source: "https://www.navyfederal.org/services/business/faqs.html",
    phase: "Application",
    action:
      "Confirm existing GO BIZ cards per business membership and the total count with Navy Federal before requesting another card.",
    limitation:
      "The FAQ describes one card per business membership and two total; exact count scope and publication date remain unknown.",
  },
  {
    seed: "americu-quickcash-single-loan",
    product: "daf0645a-23c0-40eb-98dd-27ca3be363ae",
    source: "https://www.americu.org/current-rates/",
    phase: "Application",
    action:
      "Confirm whether an existing Quick Cash loan is outstanding and review automatic payments with AmeriCU.",
    limitation:
      "The one-loan condition is published; its own policy date is not established by nearby pricing dates.",
  },
  {
    seed: "amex-bloc-recent-revenue",
    product: "216c1d91-903e-4d57-8319-73347a56a9b4",
    source: "https://www.americanexpress.com/en-us/business/business-line-of-credit/",
    phase: "Application",
    action:
      "Prepare verified recent monthly business revenue and confirm the averaging period with American Express.",
    limitation:
      "The published $3,000 monthly minimum is not an annual revenue or deposit threshold; the policy date and averaging period remain unknown.",
  },
  {
    seed: "bestegg-2026-02-prequal-stage",
    product: "bd4f1265-001b-457a-b2e9-03838b7f0965",
    source: "https://www.bestegg.com/blog/prequalify-personal-loan/",
    phase: "Application",
    action:
      "Review the soft-inquiry prequalification option first. Confirm the inquiry and verification requirements before proceeding to a formal application.",
    limitation:
      "February 19, 2026 guidance; prequalification is not approval and does not guarantee final terms.",
  },
  {
    seed: "bestegg-2025-11-state-amount-minima",
    product: "bd4f1265-001b-457a-b2e9-03838b7f0965",
    source:
      "https://support.bestegg.com/hc/en-us/articles/115002658831-How-much-can-I-borrow-Personal-Loans",
    phase: "Request planning",
    action:
      "Confirm the current state-specific requested amount minimum. The November 18, 2025 guidance lists amounts greater than $6,500 in MA, $5,000 in OH and $3,000 in GA.",
    limitation:
      "Requested principal guidance only; confirm current terms rather than treating the dated list as a denial rule.",
  },
  {
    seed: "bestegg-2025-12-application-location-conflict",
    product: "bd4f1265-001b-457a-b2e9-03838b7f0965",
    source:
      "https://support.bestegg.com/hc/en-us/articles/360020629712-What-are-the-requirements-to-apply-for-a-loan",
    phase: "Application",
    action:
      "Confirm residence-based product availability directly with Best Egg before submitting an application, especially in Nebraska.",
    limitation:
      "The December 4, 2025 help article and current product page differ on Nebraska; neither list establishes a resolved current rule.",
  },
  {
    seed: "firstcitizens-2026-10-sba-express-typical-operation",
    product: "e88ff23b-ab75-4130-ad9c-36a87b327f42",
    source:
      "https://www.firstcitizens.com/small-business/insights/finance/sba-express-loans-for-growing-businesses",
    phase: "Program review",
    action:
      "Prepare business operating-history records and ask the SBA lender which program requirements and exceptions apply.",
    limitation:
      "October 26, 2026 guidance describes one year as typical, not a universal minimum or rejection threshold.",
  },
  {
    seed: "fifththird-truly-simple-2026-launch-terms",
    product: "028cd1c2-d1a3-4322-9ce2-33944158fafe",
    source:
      "https://ir.53.com/news/news-details/2026/Fifth-Third-Launches-Truly-Simple-Credit-Card-Helping-Customers-Save-on-Interest-and-Simplify-Their-Finances/default.aspx",
    phase: "Request planning",
    action:
      "Compare existing debt and planned repayment with the current introductory APR offer and the variable rate after the promotional period.",
    limitation:
      "September 1, 2026 launch describes an 18-month promotional period, not a guaranteed current offer, limit or approval.",
  },
];

export function preparationNote(candidate: {
  seed_key: string;
  product_id: string;
  source_url: string;
  evidence_status: string;
  review_status: string;
  representable: boolean;
}): PreparationNote | undefined {
  if (
    candidate.representable ||
    candidate.evidence_status !== "primary_source_pending_owner" ||
    !["pending", "kept_as_note"].includes(candidate.review_status)
  )
    return undefined;
  return PREPARATION_NOTES.find(
    (note) =>
      note.seed === candidate.seed_key &&
      note.product === candidate.product_id &&
      note.source === candidate.source_url,
  );
}

/** Published conditional arithmetic only; never an offer, approved amount or eligibility outcome. */
export function truistIllustrativeCap(
  monthlyGrossRevenue: number,
  completedOperatingMonths: number,
  nonprofit: boolean,
): number | null {
  if (
    !Number.isFinite(monthlyGrossRevenue) ||
    monthlyGrossRevenue < 0 ||
    !Number.isSafeInteger(completedOperatingMonths) ||
    completedOperatingMonths < 0
  )
    return null;
  const startup = completedOperatingMonths < 24;
  const cap = monthlyGrossRevenue * (startup || nonprofit ? 1 : 2);
  if (!Number.isFinite(cap)) return null;
  return startup ? Math.min(25000, cap) : cap;
}

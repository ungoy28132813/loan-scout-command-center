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

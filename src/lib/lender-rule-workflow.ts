import type { PreparationNote } from "./priority-preparation";

/** Workflow classes, not new database approval statuses. */
export type LenderRuleType = "enforced" | "conditional" | "advisory";

export const LENDER_RULE_LABEL: Record<LenderRuleType, string> = {
  enforced: "Enforced requirement",
  conditional: "Conditional check",
  advisory: "Advisory guidance",
};

/**
 * Explicitly reviewed applicability descriptions for exact preparation registrations.
 * No keyword or threshold inference from research text. These checks never produce an
 * eligibility outcome, a verified fact, a credit score, or an application decision.
 */
export const CONDITIONAL_SCOPES: Readonly<Record<string, string>> = {
  wf_relationship: "Wells Fargo Personal Loan request and qualifying consumer relationship",
  "bestegg-2025-11-repeat-loan-combined-balance":
    "Returning Best Egg borrower requesting additional funds",
  amex_personal_20261023_repeat:
    "Prior Amex personal loan accepted and a new request is contemplated",
  "dcu-2026-01-membership-opening": "Loan opening when membership is not yet established",
  "nihfcu-personal-loan-membership-disbursement":
    "Funding when required membership has not yet been established",
  "nihfcu-personal-line-membership-disbursement":
    "Opening this line before membership is established",
  "firstcitizens-2026-10-sba-program-eligibility": "Request for the specific SBA-backed program",
  "truist-simple-official-revenue-cap":
    "Unsecured Simple Business Loan request with confirmed business age, revenue and entity type",
  "prosper-2026-marketplace-us-bank-account":
    "Registration or funding through the general marketplace",
  "prosper-2026-note-us-bank-account": "Funding through the individual Note Channel",
  "keybank-personal-states": "Request within the applicable geographic offer scope",
  "keybank-preferred-line-official-residency":
    "Chosen state and online versus branch application channel",
  "nfcu-gobiz-membership-card-count-20261130":
    "Existing GO BIZ card or business membership relationship",
  "americu-quickcash-single-loan": "Existing Quick Cash loan or repeat request",
  "bestegg-2025-11-state-amount-minima":
    "Request in a state with a lender-confirmed amount restriction",
  "bestegg-2025-12-application-location-conflict":
    "State-based application availability, especially the conflicting Nebraska disclosure",
  "chase-freedom-unlimited-repeat-offer-20261130":
    "Seeking the same-card new-member offer with existing or prior card history",
  "fnbo-2026-personal-line-offer-region": "Request for the specific regional introductory offer",
  "dollar-personal-loc-advance-scope-20261130":
    "Drawing funds from the revolving line rather than requesting a credit limit",
  "citizens-2026-platinum-offer": "Seeking the advertised Platinum new-account offer",
  "citizens-2026-everyday-offer": "Seeking the advertised Everyday Points new-account offer",
  "fnbo-evergreen-business-offer-region-limit-20261130":
    "Request for the advertised regional business card offer",
  "key-business-loc-scope-20261130": "Specific secured or unsecured line and renewal structure",
  "truist-small-business-loc-collateral-scope-20261130":
    "Specific line structure where collateral may be required",
  "wf-businessline-guarantee-ownership":
    "Business ownership structure and lender-confirmed guarantor scope",
  "sofi-sbl-2026-offer-repayment":
    "An actual working-capital offer with a disclosed fee and repayment schedule",
  "chase-my-loan-offer-specific-conditions":
    "Existing eligible card account with an actual My Chase Loan offer",
  "bestegg-2025-11-21-both-loans-balance-scope":
    "Second loan and unresolved definition of combined balances",
  "bestegg-second-loan-exposure": "Second loan with existing lender-specific exposure",
  "bestegg-personal-state-availability": "Residence within the current product availability scope",
  "chase-bloc-business-location-exceptions":
    "Business in a location subject to the standard policy or a relationship exception",
  "chase-bloc-primary-account-2026-11":
    "Business applicant with or without a qualifying Chase deposit account",
  "chase-bloc-primary-guarantors-2026-11": "Multi-owner business and required guarantor scope",
  "dcu-signature-deposit-discount": "Seeking the rate discount, not ordinary eligibility",
  "happymoney-2026-checking-account-disclosure":
    "Specific Payoff Loan funding and checking-account prerequisite",
  "keybank-preferred-line-online-relationship": "Online application versus an alternative channel",
  "mtb-baloc-group-credit-review-20261130":
    "Group credit exposure including the new request and possible additional review",
  "nfcu-gobiz-owner-membership-20261130":
    "Business membership and individual owner membership before applying",
  "prosper-general-personal-bank-account-20261130":
    "Applicable borrower or co-applicant bank-account type",
  "wf-businessline-operating-6m": "Operating history and possible lender exception",
};

export type ResearchRuleClass =
  | { ruleType: "conditional"; applicability: string; confirmation: "required" }
  | { ruleType: "advisory" };

/** Call only for a registered, product/source/version-bound preparation note. */
export function classifyPreparation(note: PreparationNote): ResearchRuleClass {
  const applicability = CONDITIONAL_SCOPES[note.seed];
  return applicability
    ? { ruleType: "conditional", applicability, confirmation: "required" }
    : { ruleType: "advisory" };
}

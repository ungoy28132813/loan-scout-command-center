import type { Facts, Outcome, Rule } from "./match-engine";
import { PROSPER_INQUIRY_PRODUCT } from "./prosper-inquiries";
import { AMEX_PERSONAL_ID, forAmexRequestScenario } from "./amex-personal-requirements";
import { SOFI_BUSINESS_ID, forSofiRequestScenario } from "./sofi-requirements";

export const PROSPER_HISTORY_KEY = "prosper_note_history";
export const PROSPER_HISTORY_VERSION = "prosper_note_history_v2026_09";
export const PROSPER_HISTORY_SOURCE =
  "https://www.sec.gov/Archives/edgar/data/1416265/000141626526000038/prospectus-september2026.htm";

export const historyFields = [
  ["prior", "Previously obtained a Prosper loan?", "yes_no"],
  ["outstanding_count", "Current outstanding Prosper loan count", "number"],
  ["prior_chargeoff", "Any prior charge-off on a Prosper loan?", "yes_no"],
  ["late_days_12mo", "Maximum days delinquent on a Prosper loan in the last 12 months", "number"],
  ["current", "Is the existing Prosper loan current?", "yes_no"],
  ["age_months", "Existing Prosper loan age in completed months", "number"],
  ["outstanding_principal", "Existing Prosper loan outstanding principal ($)", "number"],
  ["request_amount", "Requested new Prosper loan principal ($)", "number"],
] as const;

export function historyPrefix(productId: string) {
  return `history_${productId.replaceAll("-", "")}`;
}

export interface HistoryResult {
  outcome: Outcome;
  explanation: string;
}

const unknown = (explanation: string): HistoryResult => ({ outcome: "unknown", explanation });
const fail = (explanation: string): HistoryResult => ({ outcome: "fail", explanation });
const pass = (explanation: string): HistoryResult => ({ outcome: "pass", explanation });

/** Only the cited individual Note Channel prior-borrower conditions, not general eligibility. */
export function evaluateProsperHistory(rule: Rule, facts: Facts, stale: boolean): HistoryResult {
  if (
    stale ||
    rule.product_id !== PROSPER_INQUIRY_PRODUCT ||
    rule.input_key !== historyPrefix(rule.product_id) ||
    rule.rule_key !== PROSPER_HISTORY_KEY ||
    rule.text_threshold !== PROSPER_HISTORY_VERSION ||
    rule.source_url !== PROSPER_HISTORY_SOURCE ||
    rule.source_tier !== "verified_primary" ||
    rule.threshold !== 1 ||
    !rule.requires_verified_facts ||
    rule.application_mode !== "individual" ||
    rule.bureau !== null ||
    rule.score_model !== null ||
    rule.lookback_months !== null ||
    facts.goalType !== "personal" ||
    facts.applicationMode !== "individual"
  )
    return unknown("Exact current individual Note Channel rule scope is required.");

  const key = (suffix: string) => `${rule.input_key}_${suffix}`;
  const verified = (suffix: string) => {
    const meta = facts.answerMeta?.[key(suffix)];
    return (
      meta?.status === "answered" &&
      meta.verified === true &&
      ["staff_entered", "document_backed"].includes(meta.financial_source)
    );
  };
  const yesNo = (suffix: string) => {
    if (!verified(suffix) || facts.answers[key(suffix)] != null) return null;
    const value = facts.answerTexts?.[key(suffix)];
    return value === "yes" ? true : value === "no" ? false : null;
  };
  const number = (suffix: string, integer = true) => {
    if (!verified(suffix) || facts.answerTexts?.[key(suffix)] != null) return null;
    const value = facts.answers[key(suffix)];
    return typeof value === "number" &&
      Number.isFinite(value) &&
      value >= 0 &&
      (!integer || Number.isSafeInteger(value))
      ? value
      : null;
  };
  const prior = yesNo("prior");
  const count = number("outstanding_count");
  if (prior === null || count === null || (!prior && count > 0))
    return unknown(
      "This condition requires staff-verified, consistent prior borrowing and outstanding loan history.",
    );
  if (count > 1)
    return fail("Adding a loan would exceed the published two-loan outstanding limit.");
  if (!prior && (yesNo("prior_chargeoff") === true || (number("late_days_12mo") ?? 0) > 0))
    return unknown("Verified prior negative history contradicts the first-time borrower response.");
  if (!prior)
    return pass("Verified first-time borrower; the prior-borrower conditions do not apply.");
  const chargeoff = yesNo("prior_chargeoff");
  const lateDays = number("late_days_12mo");
  if (chargeoff === true || (lateDays !== null && lateDays > 15))
    return fail(
      "Verified Prosper-specific loan history does not meet the cited prior-borrower condition.",
    );
  if (chargeoff === null || lateDays === null)
    return unknown(
      "This condition requires staff-verified Prosper-specific charge-off and delinquency history.",
    );
  if (count === 0)
    return pass(
      "Verified prior-borrower history meets these published conditions; no outstanding loan.",
    );
  const current = yesNo("current");
  const age = number("age_months");
  const principal = number("outstanding_principal", false);
  const request = number("request_amount", false);
  if (current === false || (age !== null && age < 6))
    return fail(
      "The existing Prosper loan is not current or has been held for less than six months.",
    );
  if (
    current === null ||
    age === null ||
    principal === null ||
    principal <= 0 ||
    request === null ||
    request <= 0
  )
    return unknown(
      "This condition requires staff-verified current status, loan age, outstanding principal and requested principal.",
    );
  if (principal + request > 50000)
    return fail("The existing and requested principal together exceed the cited $50,000 cap.");
  return pass(
    "Verified existing-loan and prior-borrower conditions meet this cited version. No approval inferred.",
  );
}

/** Hypothetical alternatives cannot inherit a different verified principal request.
 * Also protects the Amex request-specific condition through the shared planner call.
 */
export function forHistoryScenario(
  facts: Facts,
  productId: string,
  amounts: readonly (number | null)[],
): Facts {
  if (productId === AMEX_PERSONAL_ID) return forAmexRequestScenario(facts, productId, amounts);
  if (productId === SOFI_BUSINESS_ID) return forSofiRequestScenario(facts, productId, amounts);
  const key = historyPrefix(productId) + "_request_amount";
  const present = amounts.filter((amount): amount is number => amount != null);
  const original = facts.answers[key];
  if (present.length && original != null && present.every((amount) => amount === original))
    return facts;
  return { ...facts, answers: { ...facts.answers, [key]: null } };
}

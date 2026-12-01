import type { Facts, Outcome, Rule } from "./match-engine";

export const AMEX_PERSONAL_ID = "29086b08-f3dc-48b9-ba73-d2cf28a8dc9b";
export const AMEX_PERSONAL_SOURCE =
  "https://www.americanexpress.com/en-us/banking/personal-loans/terms-and-conditions/";
export const AMEX_PERSONAL_VERSION = "amex_personal_2026_10_23";
export const AMEX_PERSONAL_RULES = {
  amex_personal_active_card: {
    threshold: 1,
    label: "Active American Express card",
    kind: "yes_no",
  },
  amex_personal_offer: {
    threshold: 1,
    label: "Current American Express personal loan offer",
    kind: "yes_no",
  },
  amex_personal_combined_exposure: {
    threshold: 2,
    label: "Combined active Amex personal/business loans after proposed funding",
    kind: "number",
  },
  amex_personal_min_request: {
    threshold: 3500,
    label: "Requested Amex personal-loan principal ($)",
    kind: "number",
  },
} as const;

export type AmexPersonalRuleKey = keyof typeof AMEX_PERSONAL_RULES;
export const isAmexPersonalRule = (key: string): key is AmexPersonalRuleKey =>
  Object.hasOwn(AMEX_PERSONAL_RULES, key);

export function amexPersonalInput(key: AmexPersonalRuleKey): string {
  return `${key}_${AMEX_PERSONAL_ID.replaceAll("-", "")}`;
}

export function validAmexPersonalRule(r: Rule): boolean {
  return (
    isAmexPersonalRule(r.rule_key) &&
    r.product_id === AMEX_PERSONAL_ID &&
    r.input_key === amexPersonalInput(r.rule_key) &&
    r.threshold === AMEX_PERSONAL_RULES[r.rule_key].threshold &&
    r.text_threshold === AMEX_PERSONAL_VERSION &&
    r.source_url === AMEX_PERSONAL_SOURCE &&
    r.source_tier === "verified_primary" &&
    r.application_mode === "individual" &&
    r.requires_verified_facts === true &&
    r.bureau === null &&
    r.score_model === null &&
    r.lookback_months === null
  );
}

export function evaluateAmexPersonalRequirement(
  r: Rule,
  facts: Facts,
  stale: boolean,
): { outcome: Outcome; explanation: string } {
  const result = (outcome: Outcome, explanation: string) => ({ outcome, explanation });
  const missing = () =>
    result(
      "unknown",
      "Current staff-verified evidence for this exact individual personal-loan goal is required.",
    );
  if (
    !isAmexPersonalRule(r.rule_key) ||
    !validAmexPersonalRule(r) ||
    stale ||
    facts.goalType !== "personal" ||
    facts.applicationMode !== "individual"
  )
    return missing();
  const key = amexPersonalInput(r.rule_key);
  const meta = facts.answerMeta?.[key];
  if (
    meta?.status !== "answered" ||
    !meta.verified ||
    !["staff_entered", "document_backed"].includes(meta.financial_source)
  )
    return missing();
  if (r.rule_key === "amex_personal_min_request") {
    const amount = facts.answers[key];
    if (
      facts.answerTexts?.[key] != null ||
      typeof amount !== "number" ||
      !Number.isFinite(amount) ||
      amount <= 0 ||
      amount > Number.MAX_SAFE_INTEGER
    )
      return missing();
    return result(
      amount >= 3500 ? "pass" : "fail",
      "Compared the verified requested principal with the cited $3,500 minimum request only. This does not establish creditworthiness, an approved amount or a lender decision.",
    );
  }
  if (r.rule_key === "amex_personal_combined_exposure") {
    const n = facts.answers[key];
    if (
      facts.answerTexts?.[key] != null ||
      typeof n !== "number" ||
      !Number.isSafeInteger(n) ||
      n < 1
    )
      return missing();
    return result(
      n <= 2 ? "pass" : "fail",
      "Compared the complete verified resulting count of active Amex personal and business loans, including the proposed loan. No assumed payoff or lender decision.",
    );
  }
  const text = facts.answerTexts?.[key];
  if (facts.answers[key] != null || (text !== "yes" && text !== "no")) return missing();
  return result(
    text === "yes" ? "pass" : "fail",
    "Compared the documented active-card or current-offer condition only. This does not establish continuing eligibility or approval.",
  );
}

/** Never transfer a verified actual request to a different hypothetical scenario amount. */
export function forAmexRequestScenario(
  facts: Facts,
  productId: string,
  amounts: readonly (number | null)[],
): Facts {
  if (productId !== AMEX_PERSONAL_ID) return facts;
  const key = amexPersonalInput("amex_personal_min_request");
  const original = facts.answers[key];
  const present = amounts.filter((amount): amount is number => amount != null);
  if (present.length && original != null && present.every((amount) => amount === original))
    return facts;
  return { ...facts, answers: { ...facts.answers, [key]: null } };
}

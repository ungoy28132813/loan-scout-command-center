import type { Facts, Outcome, Rule } from "./match-engine";

const AMEX = "29086b08-f3dc-48b9-ba73-d2cf28a8dc9b";
const BEST_EGG = "bd4f1265-001b-457a-b2e9-03838b7f0965";
const BEST_EGG_REPEAT =
  "https://support.bestegg.com/hc/en-us/articles/30054448901275-How-can-I-add-additional-funds-to-my-current-loan";
const BEST_EGG_APPLY =
  "https://support.bestegg.com/hc/en-us/articles/360020629712-What-are-the-requirements-to-apply-for-a-loan";
export const REPEAT_POLICY = {
  amex_personal_repeat_wait: {
    product: AMEX,
    input: "amex_personal_repeat_wait",
    version: "amex_repeat_2026_10_23",
    threshold: 60,
    source: "https://www.americanexpress.com/en-us/banking/personal-loans/terms-and-conditions/",
    label: "Amex prior acceptance, signing interval and new offer",
  },
  bestegg_open_loan_count: {
    product: BEST_EGG,
    input: "bestegg_open_loan_count",
    version: "bestegg_repeat_2025_11_21",
    threshold: 2,
    source: BEST_EGG_REPEAT,
    label: "Best Egg maximum open loans including the proposed loan",
  },
  bestegg_repeat_standing: {
    product: BEST_EGG,
    input: "bestegg_repeat_standing",
    version: "bestegg_repeat_2025_11_21",
    threshold: 1,
    source: BEST_EGG_REPEAT,
    label: "Best Egg repeat-loan standing and payment history",
  },
  bestegg_checking_account: {
    product: BEST_EGG,
    input: "bestegg_checking_account",
    version: "bestegg_apply_2025_12_04",
    threshold: 1,
    source: BEST_EGG_APPLY,
    label: "Best Egg verifiable personal checking account",
  },
} as const;
export type RepeatPolicyKey = keyof typeof REPEAT_POLICY;
export const isRepeatPolicy = (key: string): key is RepeatPolicyKey =>
  Object.hasOwn(REPEAT_POLICY, key);

export function validRepeatPolicy(r: Rule): boolean {
  if (!isRepeatPolicy(r.rule_key)) return false;
  const c = REPEAT_POLICY[r.rule_key];
  return (
    r.product_id === c.product &&
    r.input_key === c.input &&
    r.threshold === c.threshold &&
    r.text_threshold === c.version &&
    r.source_url === c.source &&
    r.source_tier === "verified_primary" &&
    r.application_mode === "individual" &&
    r.requires_verified_facts === true &&
    r.bureau === null &&
    r.score_model === null &&
    r.lookback_months === null
  );
}

export function repeatPolicyFields(
  key: RepeatPolicyKey,
): readonly (readonly [string, string, "yes_no" | "number"])[] {
  switch (key) {
    case "amex_personal_repeat_wait":
      return [
        ["prior", "Previously accepted an Amex personal loan?", "yes_no"],
        ["days", "Completed days since most recent Amex personal loan agreement signing", "number"],
        ["new_offer", "Received a new pre-approved offer after that agreement?", "yes_no"],
      ];
    case "bestegg_open_loan_count":
      return [
        ["complete", "Verified the complete set of open Best Egg loans?", "yes_no"],
        ["existing", "Current open Best Egg loans before adding one new loan", "number"],
      ];
    case "bestegg_repeat_standing":
      return [
        ["complete", "Verified the complete set of open Best Egg loans?", "yes_no"],
        ["existing", "Current open Best Egg loans before adding one new loan", "number"],
        ["standing", "Has Best Egg confirmed the existing loan is in good standing?", "yes_no"],
        ["history", "Has Best Egg confirmed the required positive payment history?", "yes_no"],
      ];
    case "bestegg_checking_account":
      return [
        ["present", "Verifiable personal checking account with routing capability?", "yes_no"],
      ];
  }
}

export function evaluateRepeatPolicy(
  r: Rule,
  facts: Facts,
  stale: boolean,
): { outcome: Outcome; explanation: string } {
  const result = (outcome: Outcome, explanation: string) => ({ outcome, explanation });
  const unknown = () =>
    result("unknown", "Exact current, staff-verified product-specific evidence is required.");
  if (
    !isRepeatPolicy(r.rule_key) ||
    !validRepeatPolicy(r) ||
    stale ||
    facts.goalType !== "personal" ||
    facts.applicationMode !== "individual"
  )
    return unknown();
  const prefix = REPEAT_POLICY[r.rule_key].input;
  const verified = (key: string) => {
    const meta = facts.answerMeta?.[key];
    return (
      meta?.status === "answered" &&
      meta.verified === true &&
      ["staff_entered", "document_backed"].includes(meta.financial_source)
    );
  };
  const yes = (suffix: string) => {
    const key = prefix + "_" + suffix;
    if (!verified(key) || facts.answers[key] != null) return null;
    const value = facts.answerTexts?.[key];
    return value === "yes" ? true : value === "no" ? false : null;
  };
  const number = (suffix: string) => {
    const key = prefix + "_" + suffix;
    const n = facts.answers[key];
    return verified(key) &&
      facts.answerTexts?.[key] == null &&
      typeof n === "number" &&
      Number.isSafeInteger(n) &&
      n >= 0
      ? n
      : null;
  };
  if (r.rule_key === "amex_personal_repeat_wait") {
    const prior = yes("prior");
    const days = number("days");
    const offer = yes("new_offer");
    if (prior === null) return unknown();
    if (prior === false)
      return days === null && offer === null
        ? result("pass", "Verified no prior acceptance; this repeat-only condition does not apply.")
        : unknown();
    if (days === null || offer === null) return unknown();
    return result(
      days >= 60 && offer ? "pass" : "fail",
      "Compared verified days since the most recent signing and the new pre-approved offer only.",
    );
  }
  if (r.rule_key === "bestegg_checking_account") {
    const present = yes("present");
    return present === null
      ? unknown()
      : result(
          present ? "pass" : "fail",
          "Application prerequisite only; no routing number or account number is collected.",
        );
  }
  const existing = number("existing");
  if (yes("complete") !== true || existing === null) return unknown();
  if (r.rule_key === "bestegg_open_loan_count")
    return result(
      existing < 2 ? "pass" : "fail",
      "Compared the verified resulting open-loan count; no assumed repayment or refinancing.",
    );
  const standing = yes("standing");
  const history = yes("history");
  if (existing === 0)
    return standing === null && history === null
      ? result("pass", "Verified no open loan; second-loan standing condition does not apply.")
      : unknown();
  if (existing !== 1 || standing === null || history === null) return unknown();
  return result(
    standing && history ? "pass" : "fail",
    "Compared lender-confirmed standing and positive payment history, not inferred report history.",
  );
}

import type { Facts, Outcome, Rule } from "./match-engine";

export const FIRST_CITIZENS_EXPRESS_ID = "e88ff23b-ab75-4130-ad9c-36a87b327f42";
export const SBA_FOR_PROFIT_KEY = "sba_express_for_profit";
export const SBA_FOR_PROFIT_INPUT =
  "sba_for_profit_" + FIRST_CITIZENS_EXPRESS_ID.replaceAll("-", "");
export const SBA_FOR_PROFIT_VERSION = "sba_13cfr120110a_2026_01";
export const SBA_FOR_PROFIT_SOURCE =
  "https://www.govinfo.gov/content/pkg/CFR-2026-title13-vol1/xhtml/CFR-2026-title13-vol1-part120-subpartA-subjectgroup-id663.html";

/** Program eligibility only; not First Citizens' proprietary underwriting policy. */
export function validSbaForProfitRule(rule: Rule): boolean {
  return (
    rule.rule_key === SBA_FOR_PROFIT_KEY &&
    rule.product_id === FIRST_CITIZENS_EXPRESS_ID &&
    rule.input_key === SBA_FOR_PROFIT_INPUT &&
    rule.text_threshold === SBA_FOR_PROFIT_VERSION &&
    rule.threshold === 1 &&
    rule.source_url === SBA_FOR_PROFIT_SOURCE &&
    rule.source_tier === "verified_primary" &&
    rule.requires_verified_facts === true &&
    rule.application_mode === "any" &&
    rule.bureau === null &&
    rule.score_model === null &&
    rule.lookback_months === null
  );
}

export function evaluateSbaForProfit(
  rule: Rule,
  facts: Facts,
  stale: boolean,
): { outcome: Outcome; explanation: string } {
  const unknown = {
    outcome: "unknown" as const,
    explanation:
      "Verify the legal status of the actual borrowing business for this SBA Express request. Do not infer it from parent ownership, business name, tax treatment or a different entity.",
  };
  if (!validSbaForProfitRule(rule) || stale || facts.goalType !== "business") return unknown;
  const meta = facts.answerMeta?.[SBA_FOR_PROFIT_INPUT];
  const value = facts.answerTexts?.[SBA_FOR_PROFIT_INPUT];
  if (
    meta?.status !== "answered" ||
    !meta.verified ||
    !["staff_entered", "document_backed"].includes(meta.financial_source) ||
    facts.answers[SBA_FOR_PROFIT_INPUT] != null ||
    (value !== "yes" && value !== "no")
  )
    return unknown;
  return {
    outcome: value === "yes" ? "pass" : "fail",
    explanation:
      "Compared only the verified for-profit status of the actual borrower under 13 CFR 120.110(a). A for-profit subsidiary is not excluded solely because its parent is nonprofit. Other program requirements and lender underwriting remain separate.",
  };
}

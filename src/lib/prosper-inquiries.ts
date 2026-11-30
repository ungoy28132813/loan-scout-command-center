import type { Facts, Rule } from "./match-engine";

export const PROSPER_INQUIRY_PRODUCT = "bcae0d72-ae30-4bec-8f61-b00d88055915";
export const PROSPER_INQUIRY_VERSION = "prosper_note_inquiries_lender_confirmed_2026_09";
export const PROSPER_INQUIRY_SOURCE =
  "https://www.sec.gov/Archives/edgar/data/1416265/000141626526000038/prospectus-september2026.htm";
export const PROSPER_INQUIRY_INPUT = "prosper_inquiries_note_6mo";
export const PROSPER_INQUIRY_CONFIRMED = "prosper_inquiries_note_6mo_confirmed";

export function validProsperInquiryRule(r: Rule): boolean {
  return (
    r.rule_key === "max_inquiries" &&
    r.product_id === PROSPER_INQUIRY_PRODUCT &&
    r.text_threshold === PROSPER_INQUIRY_VERSION &&
    r.input_key === PROSPER_INQUIRY_INPUT &&
    r.threshold === 9 &&
    r.lookback_months === 6 &&
    r.bureau === null &&
    r.score_model === null &&
    r.source_url === PROSPER_INQUIRY_SOURCE &&
    r.source_tier === "verified_primary" &&
    r.application_mode === "individual" &&
    r.requires_verified_facts === true
  );
}

/** Only the lender's documented count is accepted; never reconstruct its deduplication. */
export function prosperInquiryCount(r: Rule, facts: Facts, stale: boolean): number | null {
  if (
    !validProsperInquiryRule(r) ||
    stale ||
    facts.goalType !== "personal" ||
    facts.applicationMode !== "individual"
  )
    return null;
  const countMeta = facts.answerMeta?.[PROSPER_INQUIRY_INPUT];
  const confirmedMeta = facts.answerMeta?.[PROSPER_INQUIRY_CONFIRMED];
  const count = facts.answers[PROSPER_INQUIRY_INPUT];
  if (
    countMeta?.status !== "answered" ||
    !countMeta.verified ||
    countMeta.financial_source !== "document_backed" ||
    confirmedMeta?.status !== "answered" ||
    !confirmedMeta.verified ||
    !["staff_entered", "document_backed"].includes(confirmedMeta.financial_source) ||
    facts.answerTexts?.[PROSPER_INQUIRY_CONFIRMED] !== "yes" ||
    facts.answers[PROSPER_INQUIRY_CONFIRMED] != null ||
    facts.answerTexts?.[PROSPER_INQUIRY_INPUT] != null ||
    typeof count !== "number" ||
    !Number.isSafeInteger(count) ||
    count < 0
  )
    return null;
  return count;
}

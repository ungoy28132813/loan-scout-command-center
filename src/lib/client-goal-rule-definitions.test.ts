import { describe, expect, it } from "vitest";
import { clientGoalRuleDefinitions } from "./client-goal-rule-definitions";
import { goalQuestions } from "./goal-questions";
import { goalAnswerDraft } from "./goal-answer-draft";
import { AMEX_PERSONAL_ID, amexPersonalInput } from "./amex-personal-requirements";
import { REPEAT_POLICY } from "./repeat-policy";
import { SOFI_BUSINESS_ID, sofiPrefix } from "./sofi-requirements";
import { PROSPER_INQUIRY_INPUT, PROSPER_INQUIRY_PRODUCT } from "./prosper-inquiries";
import { historyPrefix, PROSPER_HISTORY_KEY } from "./prosper-history";

const definition = (rule_key: string, input_key: string, requires_verified_facts = true) => ({
  rule_key,
  input_key,
  requires_verified_facts,
});

describe("scoped questions from the minimal client RPC", () => {
  const rules = [
    definition("amex_personal_offer", amexPersonalInput("amex_personal_offer")),
    definition("bestegg_checking_account", REPEAT_POLICY.bestegg_checking_account.input),
    definition("max_inquiries", PROSPER_INQUIRY_INPUT),
    definition(PROSPER_HISTORY_KEY, historyPrefix(PROSPER_INQUIRY_PRODUCT)),
    definition("sofi_business_bank_account", sofiPrefix("sofi_business_bank_account")),
    definition("requires_personal_guarantee", "guarantee_835d9437df3a4fbeb5ec59418ec2e8ec"),
  ];

  it("restores only the expected product identities and separates personal and business goals", () => {
    const hydrated = clientGoalRuleDefinitions(rules);
    expect(hydrated[0]?.product_id).toBe(AMEX_PERSONAL_ID);
    expect(hydrated[1]?.product_id).toBe(REPEAT_POLICY.bestegg_checking_account.product);
    expect(hydrated[2]?.product_id).toBe(PROSPER_INQUIRY_PRODUCT);
    expect(hydrated[4]?.product_id).toBe(SOFI_BUSINESS_ID);
    const personal = goalQuestions("personal", hydrated);
    const business = goalQuestions("business", hydrated);
    expect(personal.map((q) => q.key)).toContain(PROSPER_INQUIRY_INPUT);
    expect(personal.map((q) => q.key)).toContain("bestegg_checking_account_present");
    expect(personal.some((q) => q.key.startsWith("history_"))).toBe(true);
    expect(business.some((q) => q.key.startsWith("history_"))).toBe(false);
    expect(business.map((q) => q.key)).toContain(
      sofiPrefix("sofi_business_bank_account") + "_present",
    );
    expect(business.some((q) => q.key.endsWith("_scope_confirmed"))).toBe(true);
    expect(personal.some((q) => q.key.startsWith("guarantee_"))).toBe(false);
  });

  it("does not infer identities for wrong keys or unverified definitions", () => {
    const invalid = rules.flatMap((rule) => [
      { ...rule, input_key: "incorrect" },
      { ...rule, requires_verified_facts: false },
    ]);
    expect(clientGoalRuleDefinitions(invalid).every((r) => r.product_id == null)).toBe(true);
  });
});

describe("goal answer provenance", () => {
  const question = goalQuestions(
    "personal",
    clientGoalRuleDefinitions([definition("max_inquiries", PROSPER_INQUIRY_INPUT)]),
  ).find((q) => q.key === PROSPER_INQUIRY_INPUT)!;

  it("allows document-backed verified counts only for staff using the explicit mode", () => {
    expect(question).toMatchObject({ documentBackedRequired: true, wholeNumber: true });
    expect(goalAnswerDraft(question, "9", "document_backed", false).error).toBeTruthy();
    expect(goalAnswerDraft(question, "9", "verify", true).error).toBeTruthy();
    expect(goalAnswerDraft(question, "9", "document_backed", true).answer).toMatchObject({
      verified: true,
      financial_source: "document_backed",
      value_numeric: 9,
      value_text: null,
    });
    expect(goalAnswerDraft(question, "9", "save", false).answer).toMatchObject({
      verified: false,
      financial_source: "self_reported",
    });
  });

  it("rejects malformed counts and clears skipped answers", () => {
    for (const value of ["", "-1", "0.5", "Infinity", "not a number"])
      expect(goalAnswerDraft(question, value, "document_backed", true).error).toBeTruthy();
    expect(goalAnswerDraft(question, "9", "skip", true).answer).toMatchObject({
      verified: false,
      status: "skipped",
      value_numeric: null,
      value_text: null,
      financial_source: "staff_entered",
    });
    const application = goalQuestions("personal", [])[0]!;
    expect(goalAnswerDraft(application, "invalid", "save", false).error).toBeTruthy();
    expect(goalAnswerDraft(application, "joint", "document_backed", true).error).toBeTruthy();
  });
});

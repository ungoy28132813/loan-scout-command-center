import { describe, expect, it } from "vitest";
import { evaluateRule, type Facts, type Rule } from "./match-engine";
import { goalQuestions } from "./goal-questions";
import { clientGoalRuleDefinitions } from "./client-goal-rule-definitions";
import {
  FIRST_CITIZENS_EXPRESS_ID,
  SBA_FOR_PROFIT_INPUT,
  SBA_FOR_PROFIT_KEY,
  SBA_FOR_PROFIT_SOURCE,
  SBA_FOR_PROFIT_VERSION,
} from "./sba-express-program";

const now = new Date("2026-12-01T12:00:00Z");
const rule: Rule = {
  id: "synthetic",
  product_id: FIRST_CITIZENS_EXPRESS_ID,
  rule_key: SBA_FOR_PROFIT_KEY,
  input_key: SBA_FOR_PROFIT_INPUT,
  threshold: 1,
  text_threshold: SBA_FOR_PROFIT_VERSION,
  source_url: SBA_FOR_PROFIT_SOURCE,
  source_title: "2026 CFR, 13 CFR 120.110(a)",
  source_tier: "verified_primary",
  requires_verified_facts: true,
  application_mode: "any",
  bureau: null,
  score_model: null,
  lookback_months: null,
  verified_on: "2026-12-01",
  stale_after_days: 180,
};
const facts: Facts = {
  goalType: "business",
  scores: [],
  bureau: {},
  answers: {},
  answerTexts: { [SBA_FOR_PROFIT_INPUT]: "yes" },
  answerMeta: {
    [SBA_FOR_PROFIT_INPUT]: {
      verified: true,
      status: "answered",
      financial_source: "document_backed",
    },
  },
  criticalWarnings: [],
};

describe("SBA Express program eligibility candidate", () => {
  it("compares only the verified borrowing entity, not its parent or general credit history", () => {
    expect(evaluateRule(rule, facts, now).outcome).toBe("pass");
    expect(
      evaluateRule(rule, { ...facts, answerTexts: { [SBA_FOR_PROFIT_INPUT]: "no" } }, now).outcome,
    ).toBe("fail");
    expect(evaluateRule(rule, { ...facts, answerMeta: {} }, now).outcome).toBe("unknown");
    expect(evaluateRule(rule, { ...facts, goalType: "personal" }, now).outcome).toBe("unknown");
    expect(evaluateRule(rule, { ...facts, answerTexts: {} }, now).outcome).toBe("unknown");
    expect(
      evaluateRule(rule, { ...facts, answers: { [SBA_FOR_PROFIT_INPUT]: 1 } }, now).outcome,
    ).toBe("unknown");
  });

  it("rejects altered scope, provenance, source and freshness", () => {
    for (const patch of [
      { product_id: "other" },
      { input_key: "other" },
      { text_threshold: "other" },
      { threshold: 0 },
      { source_url: "https://example.com" },
      { source_tier: "secondary_source" as const },
      { requires_verified_facts: false },
      { application_mode: "individual" as const },
      { bureau: "experian" },
      { score_model: "FICO 8" },
      { lookback_months: 6 },
      { verified_on: "2025-01-01" },
      { effective_date: "2026-12-02" },
    ])
      expect(evaluateRule({ ...rule, ...patch }, facts, now).outcome).toBe("unknown");
  });

  it("exposes the question only for the exact active rule metadata and business goal", () => {
    const metadata = clientGoalRuleDefinitions([
      {
        rule_key: SBA_FOR_PROFIT_KEY,
        input_key: SBA_FOR_PROFIT_INPUT,
        requires_verified_facts: true,
      },
    ]);
    expect(goalQuestions("business", metadata)).toContainEqual(
      expect.objectContaining({ key: SBA_FOR_PROFIT_INPUT, verificationRequired: true }),
    );
    expect(goalQuestions("personal", metadata).some((q) => q.key === SBA_FOR_PROFIT_INPUT)).toBe(
      false,
    );
    expect(goalQuestions("business", []).some((q) => q.key === SBA_FOR_PROFIT_INPUT)).toBe(false);
  });
});

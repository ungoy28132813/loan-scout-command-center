import { describe, expect, it } from "vitest";
import { evaluateRule, type Facts, type Rule } from "./match-engine";
import {
  historyPrefix,
  forHistoryScenario,
  PROSPER_HISTORY_KEY,
  PROSPER_HISTORY_SOURCE,
  PROSPER_HISTORY_VERSION,
} from "./prosper-history";
import { goalQuestions } from "./goal-questions";
import { PROSPER_INQUIRY_PRODUCT } from "./prosper-inquiries";

const productId = PROSPER_INQUIRY_PRODUCT;
const prefix = historyPrefix(productId);
const rule: Rule = {
  id: "synthetic-rule",
  product_id: productId,
  rule_key: PROSPER_HISTORY_KEY,
  bureau: null,
  score_model: null,
  lookback_months: null,
  threshold: 1,
  text_threshold: PROSPER_HISTORY_VERSION,
  input_key: prefix,
  application_mode: "individual",
  requires_verified_facts: true,
  source_tier: "verified_primary",
  source_title: "Synthetic scope fixture",
  source_url: PROSPER_HISTORY_SOURCE,
  verified_on: "2026-09-02",
  stale_after_days: 180,
};
const now = new Date("2026-11-29T12:00:00Z");

function facts(values: Record<string, string | number>): Facts {
  const f: Facts = {
    scores: [],
    bureau: {},
    answers: {},
    answerTexts: {},
    answerMeta: {},
    applicationMode: "individual",
    goalType: "personal",
    criticalWarnings: [],
  };
  for (const [suffix, value] of Object.entries(values)) {
    const key = `${prefix}_${suffix}`;
    if (typeof value === "number") f.answers[key] = value;
    else f.answerTexts![key] = value;
    f.answerMeta![key] = { status: "answered", verified: true, financial_source: "staff_entered" };
  }
  return f;
}

const existing = {
  prior: "yes",
  outstanding_count: 1,
  prior_chargeoff: "no",
  late_days_12mo: 15,
  current: "yes",
  age_months: 6,
  outstanding_principal: 20000,
  request_amount: 30000,
};
const outcome = (values: Record<string, string | number>) =>
  evaluateRule(rule, facts(values), now).outcome;

describe("Prosper individual Note Channel history", () => {
  it("handles first-time borrowers and contradictions", () => {
    expect(outcome({ prior: "no", outstanding_count: 0 })).toBe("pass");
    expect(outcome({ prior: "no", outstanding_count: 1 })).toBe("unknown");
    expect(outcome({ prior: "no", outstanding_count: 0, prior_chargeoff: "yes" })).toBe("unknown");
    expect(outcome({ prior: "yes", outstanding_count: 2 })).toBe("fail");
  });
  it("requires verified lender-specific returning history", () => {
    expect(outcome({ prior: "yes", outstanding_count: 0 })).toBe("unknown");
    expect(outcome({ ...existing, outstanding_count: 0 })).toBe("pass");
    expect(outcome({ ...existing, prior_chargeoff: "yes" })).toBe("fail");
    expect(outcome({ ...existing, late_days_12mo: 16 })).toBe("fail");
  });
  it("checks the exact age and principal boundaries", () => {
    expect(outcome(existing)).toBe("pass");
    expect(outcome({ ...existing, age_months: 5 })).toBe("fail");
    expect(outcome({ ...existing, current: "no" })).toBe("fail");
    expect(outcome({ ...existing, request_amount: 30000.01 })).toBe("fail");
    expect(outcome({ ...existing, request_amount: 0 })).toBe("unknown");
  });
  it("never substitutes unverified or different-product answers", () => {
    const f = facts(existing);
    f.answerMeta![`${prefix}_current`]!.verified = false;
    expect(evaluateRule(rule, f, now).outcome).toBe("unknown");
    expect(evaluateRule({ ...rule, product_id: "other" }, facts(existing), now).outcome).toBe(
      "unknown",
    );
    expect(evaluateRule(rule, { ...facts(existing), applicationMode: "joint" }, now).outcome).toBe(
      "unknown",
    );
    expect(evaluateRule(rule, facts(existing), new Date("2027-10-01")).outcome).toBe("unknown");
    expect(evaluateRule(rule, { ...facts(existing), goalType: "business" }, now).outcome).toBe(
      "unknown",
    );
    const malformed = facts(existing);
    malformed.answers[`${prefix}_current`] = 1;
    expect(evaluateRule(rule, malformed, now).outcome).toBe("unknown");
    const provenance = facts(existing);
    provenance.answerMeta![`${prefix}_current`]!.financial_source = "unrecognized";
    expect(evaluateRule(rule, provenance, now).outcome).toBe("unknown");
    expect(
      evaluateRule(
        { ...rule, product_id: "other", input_key: historyPrefix("other") },
        facts(existing),
        now,
      ).outcome,
    ).toBe("unknown");
  });
  it("never substitutes a verified request for a different hypothetical scenario amount", () => {
    const f = facts(existing);
    expect(evaluateRule(rule, forHistoryScenario(f, productId, [30000, null]), now).outcome).toBe(
      "pass",
    );
    expect(evaluateRule(rule, forHistoryScenario(f, productId, [30000, 31000]), now).outcome).toBe(
      "unknown",
    );
    expect(evaluateRule(rule, forHistoryScenario(f, productId, []), now).outcome).toBe("unknown");
  });
  it("generates verified product-specific questions only for personal goals", () => {
    const definition = {
      rule_key: PROSPER_HISTORY_KEY,
      input_key: prefix,
      product_id: productId,
      product_name: "Synthetic Note Channel",
      requires_verified_facts: true,
    };
    const personal = goalQuestions("personal", [definition]);
    expect(personal).toHaveLength(9);
    expect(personal.slice(1).every((q) => q.verificationRequired && q.key.startsWith(prefix))).toBe(
      true,
    );
    expect(goalQuestions("business", [definition])).toHaveLength(1);
    expect(
      goalQuestions("personal", [
        { ...definition, product_id: "other", input_key: historyPrefix("other") },
      ]),
    ).toHaveLength(1);
  });
});

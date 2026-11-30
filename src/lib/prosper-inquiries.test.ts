import { describe, expect, it } from "vitest";
import { evaluateRule, type Facts, type Rule } from "./match-engine";
import { goalQuestions } from "./goal-questions";
import {
  PROSPER_INQUIRY_PRODUCT,
  PROSPER_INQUIRY_VERSION,
  PROSPER_INQUIRY_SOURCE,
  PROSPER_INQUIRY_INPUT,
  PROSPER_INQUIRY_CONFIRMED,
} from "./prosper-inquiries";

const now = new Date("2026-11-30T12:00:00Z");
const rule: Rule = {
  id: "synthetic",
  product_id: PROSPER_INQUIRY_PRODUCT,
  rule_key: "max_inquiries",
  threshold: 9,
  bureau: null,
  score_model: null,
  lookback_months: 6,
  text_threshold: PROSPER_INQUIRY_VERSION,
  input_key: PROSPER_INQUIRY_INPUT,
  application_mode: "individual",
  requires_verified_facts: true,
  source_tier: "verified_primary",
  source_title: "Synthetic source fixture",
  source_url: PROSPER_INQUIRY_SOURCE,
  verified_on: "2026-11-30",
  stale_after_days: 180,
};
function facts(count: number): Facts {
  return {
    scores: [],
    bureau: {},
    answers: { [PROSPER_INQUIRY_INPUT]: count },
    answerTexts: { [PROSPER_INQUIRY_CONFIRMED]: "yes" },
    answerMeta: {
      [PROSPER_INQUIRY_INPUT]: {
        status: "answered",
        verified: true,
        financial_source: "document_backed",
      },
      [PROSPER_INQUIRY_CONFIRMED]: {
        status: "answered",
        verified: true,
        financial_source: "staff_entered",
      },
    },
    applicationMode: "individual",
    goalType: "personal",
    criticalWarnings: [],
  };
}

describe("Prosper Note Channel lender-confirmed inquiries", () => {
  it("checks the documented inclusive threshold", () => {
    for (const n of [0, 8, 9]) {
      expect(evaluateRule(rule, facts(n), now).outcome).toBe("pass");
    }
    expect(evaluateRule(rule, facts(10), now).outcome).toBe("fail");
  });
  it("requires a verified document-backed count and separate confirmation", () => {
    for (const n of [-1, 1.5, NaN, Infinity]) {
      expect(evaluateRule(rule, facts(n), now).outcome).toBe("unknown");
    }
    const f = facts(9);
    f.answerMeta![PROSPER_INQUIRY_INPUT]!.financial_source = "staff_entered";
    expect(evaluateRule(rule, f, now).outcome).toBe("unknown");
    const g = facts(9);
    g.answerMeta![PROSPER_INQUIRY_CONFIRMED]!.verified = false;
    expect(evaluateRule(rule, g, now).outcome).toBe("unknown");
    expect(evaluateRule(rule, { ...facts(9), answerTexts: {} }, now).outcome).toBe(
      "unknown",
    );
    expect(evaluateRule(rule, { ...facts(9), answers: {} }, now).outcome).toBe("unknown");
  });
  it("does not substitute raw counts or extend to other products or scopes", () => {
    const f = facts(9);
    for (const r of [
      { ...rule, product_id: "other" },
      { ...rule, source_url: "https://example.invalid" },
      { ...rule, threshold: 10 },
      { ...rule, lookback_months: 12 },
      { ...rule, text_threshold: "deduplicated" },
    ]) {
      expect(evaluateRule(r, f, now).outcome).toBe("unknown");
    }
    expect(evaluateRule(rule, { ...f, goalType: "business" }, now).outcome).toBe("unknown");
    expect(evaluateRule(rule, { ...f, applicationMode: "joint" }, now).outcome).toBe("unknown");
    expect(evaluateRule(rule, f, new Date("2028-01-01")).outcome).toBe("unknown");
  });
  it("requests both scoped inputs only for the exact personal product", () => {
    const def = {
      rule_key: rule.rule_key,
      product_id: PROSPER_INQUIRY_PRODUCT,
      input_key: PROSPER_INQUIRY_INPUT,
      requires_verified_facts: true,
    };
    const q = goalQuestions("personal", [def]);
    expect(q.map((x) => x.key)).toEqual(
      expect.arrayContaining([PROSPER_INQUIRY_INPUT, PROSPER_INQUIRY_CONFIRMED]),
    );
    expect(q.filter((x) => x.key.startsWith("prosper_inquiries_")).every((x) => x.verificationRequired)).toBe(true);
    expect(goalQuestions("business", [def]).map((x) => x.key)).not.toContain(
      PROSPER_INQUIRY_INPUT,
    );
    expect(goalQuestions("personal", [{ ...def, product_id: "other" }]).map((x) => x.key)).not.toContain(
      PROSPER_INQUIRY_INPUT,
    );
  });
});

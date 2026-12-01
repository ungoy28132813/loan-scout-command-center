import { describe, expect, it } from "vitest";
import { evaluateRule, type Facts, type Rule } from "./match-engine";
import { goalQuestions } from "./goal-questions";
import { REPEAT_POLICY, type RepeatPolicyKey } from "./repeat-policy";

const now = new Date("2026-11-30T12:00:00Z");
function rule(key: RepeatPolicyKey): Rule {
  const c = REPEAT_POLICY[key];
  return {
    id: "synthetic",
    rule_key: key,
    product_id: c.product,
    input_key: c.input,
    text_threshold: c.version,
    threshold: c.threshold,
    source_url: c.source,
    source_title: "Synthetic fixture",
    source_tier: "verified_primary",
    application_mode: "individual",
    requires_verified_facts: true,
    verified_on: "2026-11-30",
    stale_after_days: 30,
    bureau: null,
    score_model: null,
    lookback_months: null,
  };
}
function facts(key: RepeatPolicyKey, values: Record<string, string | number>): Facts {
  const f: Facts = {
    scores: [],
    bureau: {},
    answers: {},
    answerTexts: {},
    answerMeta: {},
    goalType: "personal",
    applicationMode: "individual",
    criticalWarnings: [],
  };
  for (const [suffix, value] of Object.entries(values)) {
    const k = REPEAT_POLICY[key].input + "_" + suffix;
    if (typeof value === "number") f.answers[k] = value;
    else f.answerTexts![k] = value;
    f.answerMeta![k] = {
      status: "answered",
      verified: true,
      financial_source: "document_backed",
    };
  }
  return f;
}
const outcome = (key: RepeatPolicyKey, values: Record<string, string | number>) =>
  evaluateRule(rule(key), facts(key, values), now).outcome;

describe("exact repeat borrowing rules", () => {
  it("uses the 60-day boundary and new offer together", () => {
    const key = "amex_personal_repeat_wait";
    expect(outcome(key, { prior: "no" })).toBe("pass");
    expect(outcome(key, { prior: "no", days: 60 })).toBe("unknown");
    expect(outcome(key, { prior: "yes", days: 59, new_offer: "yes" })).toBe("fail");
    expect(outcome(key, { prior: "yes", days: 60, new_offer: "yes" })).toBe("pass");
    expect(outcome(key, { prior: "yes", days: 60, new_offer: "no" })).toBe("fail");
    expect(outcome(key, { prior: "yes", days: 60 })).toBe("unknown");
    expect(outcome(key, { prior: "yes", days: 60.5, new_offer: "yes" })).toBe("unknown");
  });
  it("counts the proposed Best Egg loan without assuming payoff", () => {
    const key = "bestegg_open_loan_count";
    for (const existing of [0, 1]) {
      expect(outcome(key, { complete: "yes", existing })).toBe("pass");
    }
    expect(outcome(key, { complete: "yes", existing: 2 })).toBe("fail");
    expect(outcome(key, { complete: "no", existing: 0 })).toBe("unknown");
    expect(outcome(key, { complete: "yes", existing: -1 })).toBe("unknown");
  });
  it("requires lender-confirmed standing and positive payment history", () => {
    const key = "bestegg_repeat_standing";
    expect(outcome(key, { complete: "yes", existing: 0 })).toBe("pass");
    expect(outcome(key, { complete: "yes", existing: 1, standing: "yes", history: "yes" })).toBe(
      "pass",
    );
    expect(outcome(key, { complete: "yes", existing: 1, standing: "no", history: "yes" })).toBe(
      "fail",
    );
    expect(outcome(key, { complete: "yes", existing: 1, standing: "yes" })).toBe("unknown");
  });
  it("isolates checking-account prerequisite, product, provenance and application mode", () => {
    const key = "bestegg_checking_account";
    expect(outcome(key, { present: "yes" })).toBe("pass");
    expect(outcome(key, { present: "no" })).toBe("fail");
    expect(outcome(key, { present: 1 })).toBe("unknown");
    const f = facts(key, { present: "yes" });
    const r = rule(key);
    expect(evaluateRule({ ...r, product_id: "other" }, f, now).outcome).toBe("unknown");
    expect(evaluateRule({ ...r, threshold: 2 }, f, now).outcome).toBe("unknown");
    expect(evaluateRule(r, { ...f, goalType: "business" }, now).outcome).toBe("unknown");
    expect(evaluateRule(r, { ...f, applicationMode: "joint" }, now).outcome).toBe("unknown");
    expect(evaluateRule(r, f, new Date("2027-03-01")).outcome).toBe("unknown");
    f.answerMeta![key + "_present"]!.financial_source = "self_reported";
    expect(evaluateRule(r, f, now).outcome).toBe("unknown");
  });
  it("requests goal-specific questions only for exact product and mode", () => {
    const key = "amex_personal_repeat_wait";
    const def = {
      rule_key: key,
      product_id: REPEAT_POLICY[key].product,
      input_key: key,
      requires_verified_facts: true,
    };
    expect(goalQuestions("personal", [def])).toHaveLength(4);
    expect(goalQuestions("business", [def])).toHaveLength(1);
    expect(goalQuestions("personal", [{ ...def, product_id: "other" }])).toHaveLength(1);
  });
});

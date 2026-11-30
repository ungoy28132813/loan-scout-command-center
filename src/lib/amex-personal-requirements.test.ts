import { describe, expect, it } from "vitest";
import { evaluateRule, type Facts, type Rule } from "./match-engine";
import { goalQuestions } from "./goal-questions";
import {
  AMEX_PERSONAL_ID,
  AMEX_PERSONAL_RULES,
  AMEX_PERSONAL_SOURCE,
  AMEX_PERSONAL_VERSION,
  amexPersonalInput,
  type AmexPersonalRuleKey,
} from "./amex-personal-requirements";

const now = new Date("2026-11-30T12:00:00Z");
function rule(key: AmexPersonalRuleKey): Rule {
  return {
    id: "synthetic",
    product_id: AMEX_PERSONAL_ID,
    rule_key: key,
    threshold: AMEX_PERSONAL_RULES[key].threshold,
    input_key: amexPersonalInput(key),
    text_threshold: AMEX_PERSONAL_VERSION,
    source_tier: "verified_primary",
    source_title: "Synthetic primary-source fixture",
    source_url: AMEX_PERSONAL_SOURCE,
    verified_on: "2026-11-29",
    stale_after_days: 180,
    requires_verified_facts: true,
    application_mode: "individual",
    bureau: null,
    score_model: null,
    lookback_months: null,
  };
}
function facts(key: AmexPersonalRuleKey, value: number | string): Facts {
  const input = amexPersonalInput(key);
  return {
    scores: [],
    bureau: {},
    answers: typeof value === "number" ? { [input]: value } : {},
    answerTexts: typeof value === "string" ? { [input]: value } : {},
    answerMeta: {
      [input]: { status: "answered", verified: true, financial_source: "staff_entered" },
    },
    goalType: "personal",
    applicationMode: "individual",
    criticalWarnings: [],
  };
}
describe("Amex exact dated personal loan requirements", () => {
  it("checks card and offer separately, without inferring approval", () => {
    for (const key of ["amex_personal_active_card", "amex_personal_offer"] as const) {
      expect(evaluateRule(rule(key), facts(key, "yes"), now).outcome).toBe("pass");
      expect(evaluateRule(rule(key), facts(key, "no"), now).outcome).toBe("fail");
      expect(evaluateRule(rule(key), facts(key, "unknown"), now).outcome).toBe("unknown");
      expect(evaluateRule(rule(key), facts(key, 1), now).outcome).toBe("unknown");
    }
  });
  it("uses the complete resulting combined exposure, not just existing personal loans", () => {
    const key = "amex_personal_combined_exposure";
    for (const n of [1, 2]) {
      expect(evaluateRule(rule(key), facts(key, n), now).outcome).toBe("pass");
    }
    expect(evaluateRule(rule(key), facts(key, 3), now).outcome).toBe("fail");
    for (const n of [0, -1, 1.5]) {
      expect(evaluateRule(rule(key), facts(key, n), now).outcome).toBe("unknown");
    }
  });
  it("isolates product, application mode, goal and evidence provenance", () => {
    const key = "amex_personal_offer";
    const r = rule(key);
    const f = facts(key, "yes");
    expect(evaluateRule({ ...r, product_id: "other" }, f, now).outcome).toBe("unknown");
    expect(evaluateRule({ ...r, text_threshold: null }, f, now).outcome).toBe("unknown");
    expect(evaluateRule(r, { ...f, applicationMode: "joint" }, now).outcome).toBe("unknown");
    expect(evaluateRule(r, { ...f, goalType: "business" }, now).outcome).toBe("unknown");
    f.answerMeta![amexPersonalInput(key)]!.verified = false;
    expect(evaluateRule(r, f, now).outcome).toBe("unknown");
  });
  it("asks only for exact verified goal inputs", () => {
    const key = "amex_personal_active_card";
    const def = {
      rule_key: key,
      product_id: AMEX_PERSONAL_ID,
      input_key: amexPersonalInput(key),
      requires_verified_facts: true,
    };
    expect(goalQuestions("personal", [def])).toHaveLength(2);
    expect(goalQuestions("business", [def])).toHaveLength(1);
    expect(goalQuestions("personal", [{ ...def, product_id: "other" }])).toHaveLength(1);
  });
});

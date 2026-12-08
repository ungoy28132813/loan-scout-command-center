import { describe, expect, it } from "vitest";
import { evaluateRule, type Facts, type Rule } from "./match-engine";
import { goalQuestions } from "./goal-questions";
import { forHistoryScenario } from "./prosper-history";
import { SOFI_RULES, sofiPrefix, type SofiRuleKey } from "./sofi-requirements";

const now = new Date("2026-11-30T12:00:00Z");
function rule(key: SofiRuleKey): Rule {
  const config = SOFI_RULES[key];
  return {
    id: "synthetic",
    product_id: config.product,
    rule_key: key,
    bureau: null,
    score_model: null,
    lookback_months: null,
    threshold: config.threshold,
    text_threshold: config.version,
    input_key: sofiPrefix(key),
    application_mode: "individual",
    requires_verified_facts: true,
    source_tier: "verified_primary",
    source_title: "Synthetic source fixture",
    source_url: config.source,
    verified_on: "2026-11-29",
    stale_after_days: 180,
  };
}
function facts(key: SofiRuleKey, values: Record<string, string | number>): Facts {
  const f: Facts = {
    scores: [],
    bureau: {},
    answers: {},
    answerTexts: {},
    answerMeta: {},
    applicationMode: "individual",
    goalType: SOFI_RULES[key].goal,
    criticalWarnings: [],
  };
  for (const [suffix, value] of Object.entries(values)) {
    const k = `${sofiPrefix(key)}_${suffix}`;
    if (typeof value === "number") f.answers[k] = value;
    else f.answerTexts![k] = value;
    f.answerMeta![k] = { status: "answered", verified: true, financial_source: "staff_entered" };
  }
  return f;
}
const repeat = "sofi_personal_repeat_history";
const employment = "sofi_personal_employment";
const bank = "sofi_business_bank_account";
const checking = "sofi_business_checking_history";
const outcome = (key: SofiRuleKey, values: Record<string, number | string>) =>
  evaluateRule(rule(key), facts(key, values), now).outcome;

describe("SoFi exact product evidence", () => {
  it("checks complete repeat-loan records and payment boundaries", () => {
    expect(outcome(repeat, { existing_count: 0, complete: "yes" })).toBe("pass");
    expect(outcome(repeat, { existing_count: 0 })).toBe("unknown");
    expect(outcome(repeat, { existing_count: 2, complete: "yes", minimum_payments: 2 })).toBe(
      "fail",
    );
    expect(
      outcome(repeat, {
        existing_count: 2,
        complete: "yes",
        minimum_payments: 3,
        all_latest_three_on_time: "yes",
      }),
    ).toBe("pass");
    expect(
      outcome(repeat, {
        existing_count: 2,
        complete: "yes",
        minimum_payments: 3,
        all_latest_three_on_time: "no",
      }),
    ).toBe("fail");
    expect(
      outcome(repeat, {
        existing_count: 2,
        complete: "no",
        minimum_payments: 3,
        all_latest_three_on_time: "yes",
      }),
    ).toBe("unknown");
  });
  it("never assumes discretionary income insufficient", () => {
    expect(outcome(employment, { employed: "yes" })).toBe("pass");
    expect(outcome(employment, { employed: "no", offer: "yes", start_days: 90 })).toBe("pass");
    expect(outcome(employment, { employed: "no", offer: "yes", start_days: 91 })).toBe("unknown");
    expect(outcome(employment, { employed: "no", offer: "no" })).toBe("unknown");
    expect(
      outcome(employment, { employed: "no", offer: "no", other_income_ruled_out: "yes" }),
    ).toBe("fail");
  });
  it("requires verified bank evidence and isolates goals, products, and unsupported dates", () => {
    expect(outcome(bank, { present: "yes" })).toBe("pass");
    expect(outcome(bank, { present: "no" })).toBe("fail");
    expect(outcome(bank, {})).toBe("unknown");
    expect(outcome(checking, { months: 3 })).toBe("unknown");
    const f = facts(bank, { present: "yes" });
    expect(evaluateRule(rule(bank), { ...f, goalType: "personal" }, now).outcome).toBe("unknown");
    expect(evaluateRule({ ...rule(bank), product_id: "other" }, f, now).outcome).toBe("unknown");
    expect(evaluateRule(rule(bank), { ...f, applicationMode: "joint" }, now).outcome).toBe(
      "unknown",
    );
    f.answerMeta![`${sofiPrefix(bank)}_present`]!.verified = false;
    expect(evaluateRule(rule(bank), f, now).outcome).toBe("unknown");
  });
  it("generates verified questions only for the exact product and goal", () => {
    const r = rule(bank);
    const def = {
      rule_key: bank,
      product_id: SOFI_RULES[bank].product,
      input_key: r.input_key ?? null,
      product_name: "Synthetic business product",
      requires_verified_facts: true,
    };
    expect(goalQuestions("business", [def])).toHaveLength(2);
    expect(goalQuestions("business", [def])[1]?.verificationRequired).toBe(true);
    expect(goalQuestions("personal", [def])).toHaveLength(1);
    expect(goalQuestions("business", [{ ...def, product_id: "other" }])).toHaveLength(1);
  });
});

describe("SoFi business request envelope", () => {
  const key = "sofi_business_request_range";
  it("checks inclusive published endpoints only for a confirmed offer scope", () => {
    expect(outcome(key, { amount: 2499, scope_confirmed: "yes" })).toBe("fail");
    expect(outcome(key, { amount: 2500, scope_confirmed: "yes" })).toBe("pass");
    expect(outcome(key, { amount: 250000, scope_confirmed: "yes" })).toBe("pass");
    expect(outcome(key, { amount: 250001, scope_confirmed: "yes" })).toBe("fail");
    expect(outcome(key, { amount: 5000 })).toBe("unknown");
    expect(outcome(key, { amount: 5000, scope_confirmed: "no" })).toBe("unknown");
    expect(outcome(key, { amount: 0, scope_confirmed: "yes" })).toBe("unknown");
  });

  it("withholds verified request evidence in different hypothetical scenarios", () => {
    const f = facts(key, { amount: 5000, scope_confirmed: "yes" });
    const productId = SOFI_RULES[key].product;
    expect(evaluateRule(rule(key), forHistoryScenario(f, productId, [5000]), now).outcome).toBe(
      "pass",
    );
    expect(evaluateRule(rule(key), forHistoryScenario(f, productId, [6000]), now).outcome).toBe(
      "unknown",
    );
    expect(evaluateRule(rule(key), forHistoryScenario(f, productId, []), now).outcome).toBe(
      "unknown",
    );
    expect(evaluateRule({ ...rule(key), source_url: "https://example.com" }, f, now).outcome).toBe(
      "unknown",
    );
    expect(evaluateRule({ ...rule(key), threshold: 1000 }, f, now).outcome).toBe("unknown");
  });
});

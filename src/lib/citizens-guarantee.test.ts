import { describe, expect, it } from "vitest";
import { evaluateRule, type Facts, type Rule } from "./match-engine";
import { goalQuestions } from "./goal-questions";
import {
  CITIZENS_GUARANTEE_SOURCE,
  CITIZENS_GUARANTEE_VERSION,
  citizensGuaranteeScopeKey,
} from "./citizens-guarantee";

const now = new Date("2026-11-30T12:00:00Z");
const products = ["835d9437-df3a-4fbe-b5ec-59418ec2e8ec", "fc04799e-0668-4b39-b68e-3eae517155b9"];
const verified = { status: "answered", verified: true, financial_source: "staff_entered" };
function rule(product: string): Rule {
  return {
    id: "synthetic",
    product_id: product,
    rule_key: "requires_personal_guarantee",
    bureau: null,
    score_model: null,
    lookback_months: null,
    threshold: 1,
    text_threshold: CITIZENS_GUARANTEE_VERSION,
    input_key: `guarantee_${product.replaceAll("-", "")}`,
    application_mode: "individual",
    requires_verified_facts: true,
    source_tier: "verified_primary",
    source_title: "Synthetic source fixture",
    source_url: CITIZENS_GUARANTEE_SOURCE,
    verified_on: "2026-11-29",
    stale_after_days: 180,
  };
}
function facts(product: string, willing: string, scoped: string): Facts {
  const key = rule(product).input_key!;
  const scope = citizensGuaranteeScopeKey(product)!;
  return {
    scores: [],
    bureau: {},
    answers: {},
    answerTexts: { [key]: willing, [scope]: scoped },
    answerMeta: { [key]: verified, [scope]: verified },
    applicationMode: "individual",
    goalType: "business",
    criticalWarnings: [],
  };
}

describe("Citizens guarantee disclosure scope", () => {
  for (const product of products) {
    it("requires verified channel and never treats willingness as a signed guarantee", () => {
      const r = rule(product);
      expect(evaluateRule(r, facts(product, "no", "yes"), now).outcome).toBe("fail");
      expect(evaluateRule(r, facts(product, "yes", "yes"), now).outcome).toBe("unknown");
      expect(evaluateRule(r, facts(product, "no", "no"), now).outcome).toBe("unknown");
      expect(
        evaluateRule({ ...r, text_threshold: null }, facts(product, "no", "yes"), now).outcome,
      ).toBe("unknown");
      const f = facts(product, "no", "yes");
      f.answerMeta![citizensGuaranteeScopeKey(product)!] = { ...verified, verified: false };
      expect(evaluateRule(r, f, now).outcome).toBe("unknown");
      expect(
        evaluateRule(r, { ...facts(product, "no", "yes"), goalType: "personal" }, now).outcome,
      ).toBe("unknown");
      expect(
        evaluateRule(
          r,
          facts(
            products.find((id) => id !== product)!,
            "no",
            "yes",
          ),
          now,
        ).outcome,
      ).toBe("unknown");
    });
  }

  it("requires separate product-specific scope and readiness questions", () => {
    const r = rule(products[0]!);
    const questions = goalQuestions("business", [
      {
        rule_key: r.rule_key,
        product_id: products[0]!,
        product_name: "Synthetic card",
        input_key: r.input_key!,
        requires_verified_facts: true,
      },
    ]);
    expect(questions.map((q) => q.key)).toContain(citizensGuaranteeScopeKey(products[0]!));
    expect(
      questions.find((q) => q.key === citizensGuaranteeScopeKey(products[0]!))
        ?.verificationRequired,
    ).toBe(true);
  });
});

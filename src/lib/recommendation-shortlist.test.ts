import { describe, expect, it } from "vitest";
import { recommendationShortlist } from "./recommendation-shortlist";
import { creditCompatibility } from "./report-only-screening";
import type { Condition } from "./match-engine";

const condition = (rule_key: string, outcome: Condition["outcome"]): Condition => ({
  rule_id: rule_key,
  rule_key,
  label: rule_key,
  required: "Synthetic criterion",
  observed: "Synthetic observation",
  outcome,
  explanation: "Synthetic test",
  source_tier: "verified_primary",
  source_title: "Synthetic evidence",
  source_url: "https://example.com",
  verified_on: "2026-11-01",
  stale: false,
});

const product = (id: string, product_type: string, conditions: Condition[]) => ({
  product: { id, product_type },
  compatibility: creditCompatibility(conditions),
});

describe("report recommendation shortlist", () => {
  it("ranks only supported products and assigns equal evidence equal ranks", () => {
    const score = condition("min_score", "pass");
    const utilization = condition("max_utilization_pct", "pass");
    const result = recommendationShortlist(
      [
        product("b", "credit_card", [score, utilization]),
        product("a", "credit_card", [score, utilization]),
        product("c", "credit_card", [score]),
        product("d", "credit_card", []),
        product("e", "credit_card", [score, condition("max_inquiries", "fail")]),
        product("f", "credit_card", [score, condition("min_score", "unknown")]),
      ],
      "all",
    );
    expect(result.shortlist.map(({ row, rank, tied }) => [row.product.id, rank, tied])).toEqual([
      ["a", 1, true],
      ["b", 1, true],
      ["c", 3, false],
    ]);
    expect(result.insufficient.map((row) => row.product.id)).toEqual(["d"]);
    expect(result.unmet.map((row) => row.product.id)).toEqual(["e"]);
    expect(result.review.map((row) => row.product.id)).toEqual(["f"]);
  });

  it("never mixes business cards or personal loans into business term and LOC results", () => {
    const products = [
      product("a", "business_loan", []),
      product("b", "business_line_of_credit", []),
      product("c", "business_credit_card", []),
      product("d", "personal_loan", []),
      product("e", "credit_card", []),
    ];
    const result = recommendationShortlist(products, "business_funding");
    expect(result.insufficient.map((row) => row.product.id)).toEqual(["a", "b"]);
    expect(result.shortlist).toEqual([]);
    expect(result.total).toBe(2);
    expect(recommendationShortlist(products, "credit_card").total).toBe(1);
  });
});

describe("reviewed funding guidance", () => {
  it("never ranks an unsupported product even if a caller supplied a passing condition", () => {
    const unsupported = {
      ...product("feature", "credit_card_feature", [condition("min_score", "pass")]),
      screeningSupported: false,
    };
    expect(recommendationShortlist([unsupported], "all").shortlist).toEqual([]);
  });

  it("keeps score guidance separate from unrelated unknown financial requirements", () => {
    const reference = {
      label: "Stored minimum-score reference",
      ruleKey: "min_score",
      threshold: 660,
      readings: [{ value: 690 }],
    };
    const unresolved = {
      ...product("unresolved", "personal_loan", []),
      activeRuleCount: 1,
      storedReferences: [reference],
    };
    const result = recommendationShortlist([unresolved], "personal_loan");
    expect(result.shortlist).toEqual([]);
    expect(result.guidance.map(({ row }) => row.product.id)).toEqual(["unresolved"]);
    expect(result.guidance[0]?.tier).toBe("Published minimum guidance");
  });

  it("keeps a partly proven credit area in review, not in the ranked shortlist", () => {
    const mixed = product("mixed", "personal_loan", [
      condition("min_score", "pass"),
      condition("min_score", "unknown"),
      condition("max_collections", "pass"),
    ]);
    const known = product("known", "personal_loan", [condition("max_collections", "pass")]);
    const result = recommendationShortlist([mixed, known], "personal_loan");
    expect(result.shortlist.map(({ row }) => row.product.id)).toEqual(["known"]);
    expect(result.review.map((row) => row.product.id)).toEqual(["mixed"]);
  });

  it("shows aligned guidance separately without promoting it to eligibility", () => {
    const reference = {
      label: "Stored minimum-score reference",
      ruleKey: "min_score",
      threshold: 660,
      readings: [{ value: 680 }, { value: 700 }],
    };
    const rows = [
      { ...product("a", "personal_loan", []), storedReferences: [reference] },
      {
        ...product("b", "personal_loan", []),
        storedReferences: [{ ...reference, readings: [{ value: 650 }, { value: 700 }] }],
      },
      {
        ...product("c", "personal_loan", [condition("max_collections", "fail")]),
        storedReferences: [reference],
      },
    ];
    const result = recommendationShortlist(rows, "all");
    expect(result.shortlist).toEqual([]);
    expect(result.guidance.map(({ row }) => row.product.id)).toEqual(["a"]);
    expect(result.guidance[0]?.reasons[0]).toContain("660");
  });
});

describe("core evidence priority and conflicting references", () => {
  it("prioritizes documented core credit criteria before other credit comparisons", () => {
    const core = product("core", "personal_loan", [
      condition("min_score", "pass"),
      condition("max_collections", "pass"),
    ]);
    const other = product("other", "personal_loan", [
      condition("min_score", "pass"),
      condition("max_utilization_pct", "pass"),
      condition("max_inquiries", "pass"),
    ]);
    const result = recommendationShortlist([other, core], "personal_loan");
    expect(result.shortlist.map(({ row, rank }) => [row.product.id, rank])).toEqual([
      ["core", 1],
      ["other", 2],
    ]);
  });

  it("does not promote aligned guidance when another comparable reference conflicts", () => {
    const row = {
      ...product("mixed", "personal_loan", []),
      storedReferences: [
        {
          label: "Stored minimum-score reference",
          ruleKey: "min_score",
          threshold: 660,
          readings: [{ value: 700 }],
        },
        {
          label: "Typical profile reference",
          ruleKey: "min_score",
          threshold: 720,
          readings: [{ value: 700 }],
        },
      ],
    };
    const result = recommendationShortlist([row], "all");
    expect(result.guidance).toEqual([]);
    expect(result.insufficient).toEqual([row]);
  });
});

describe("conflicting advisory and verified comparisons", () => {
  it("moves a positive rule comparison with conflicting score guidance into review", () => {
    const mixed = {
      ...product("mixed", "personal_loan", [condition("min_score", "pass")]),
      storedReferences: [
        {
          label: "Stored minimum-score reference",
          ruleKey: "min_score",
          threshold: 760,
          readings: [{ value: 740 }],
        },
      ],
    };
    const known = product("known", "personal_loan", [condition("min_score", "pass")]);
    const result = recommendationShortlist([mixed, known], "all");
    expect(result.shortlist.map(({ row }) => row.product.id)).toEqual(["known"]);
    expect(result.review).toEqual([mixed]);
    expect(result.unmet).toEqual([]);
  });
});

import { describe, expect, it } from "vitest";
import { recommendationOrdering } from "./recommendation-ordering";
import type { reportEstimationPresentation } from "./report-estimation-integration";
import { creditCompatibility } from "./report-only-screening";
import type { Condition } from "./match-engine";

type Estimate = ReturnType<typeof reportEstimationPresentation>;
const condition: Condition = {
  rule_id: "synthetic",
  rule_key: "min_score",
  label: "Synthetic score",
  required: "600",
  observed: "700",
  outcome: "pass",
  explanation: "Synthetic test",
  source_tier: "verified_primary",
  source_title: "Synthetic",
  source_url: "https://example.com",
  verified_on: "2026-11-01",
  stale: false,
};
function estimate(probability: number, amount: number): Estimate {
  return {
    status: "released_model",
    approvalProbability: probability,
    approvalInterval: [0.3, 0.9],
    estimatedCreditLimit: { lower: amount / 2, median: amount, upper: amount * 2 },
    estimatedLoanAmount: null,
    release: {
      id: "synthetic-test-only",
      evaluatedOn: "2026-11-29",
      trainCount: 100,
      holdoutCount: 50,
    },
  };
}
function ranked(id: string, rank: number, estimation: Estimate | undefined) {
  return {
    row: {
      product: { id, product_type: "credit_card" },
      compatibility: creditCompatibility([condition]),
      ...(estimation ? { estimation } : {}),
    },
    rank,
    tied: false,
  };
}
const rows = [
  ranked("a", 1, undefined),
  ranked("b", 2, estimate(0.5, 10000)),
  ranked("c", 3, estimate(0.7, 5000)),
];
const ids = (result: ReturnType<typeof recommendationOrdering>) =>
  result.ordered.map((entry) => entry.row.product.id);

describe("recommendation estimate ordering", () => {
  it("orders estimates without changing evidence rank or mutating input", () => {
    const approval = recommendationOrdering(rows, "approval");
    expect(ids(approval)).toEqual(["c", "b", "a"]);
    expect(approval.ordered.map((entry) => entry.rank)).toEqual([3, 2, 1]);
    expect(ids(recommendationOrdering(rows, "funding"))).toEqual(["b", "c", "a"]);
    expect(ids(recommendationOrdering(rows, "evidence"))).toEqual(["a", "b", "c"]);
    expect(approval.approvalCount).toBe(2);
    expect(approval.fundingCount).toBe(2);
  });

  it("preserves evidence ordering when no released estimates exist", () => {
    const result = recommendationOrdering([rows[0]!], "approval");
    expect(result.appliedOrder).toBe("evidence");
    expect(result.canOrderApproval).toBe(false);
    expect(result.canOrderFunding).toBe(false);
  });

  it("does not compare funding across different product types", () => {
    const loan = {
      ...rows[1]!,
      row: {
        ...rows[1]!.row,
        product: { id: "loan", product_type: "personal_loan" },
        estimation: {
          ...estimate(0.8, 3000),
          estimatedCreditLimit: null,
          estimatedLoanAmount: { lower: 1000, median: 3000, upper: 6000 },
        },
      },
    };
    const result = recommendationOrdering([rows[0]!, loan, rows[2]!], "funding");
    expect(result.appliedOrder).toBe("evidence");
    expect(result.canOrderFunding).toBe(false);
    expect(result.fundingCount).toBe(2);
  });

  it("withholds invalid, unreleased and unmet comparisons", () => {
    const invalid = [
      ranked("invalid", 1, estimate(Infinity, 5000)),
      ranked("unreleased", 2, { ...estimate(0.7, 5000), status: "release_invalid" }),
      {
        ...ranked("unmet", 3, estimate(0.9, 10000)),
        row: {
          ...ranked("unmet", 3, estimate(0.9, 10000)).row,
          compatibility: creditCompatibility([{ ...condition, outcome: "fail" }]),
        },
      },
    ];
    const result = recommendationOrdering(invalid, "approval");
    expect(result.approvalCount).toBe(0);
    expect(result.fundingCount).toBe(0);
    expect(result.appliedOrder).toBe("evidence");
  });
});

import { describe, expect, it } from "vitest";
import { evaluateReportEstimation, reportEstimationScope } from "./report-estimation-integration";
import type { HistoricalObservation } from "./historical-cohort-estimator";
import type { Rule } from "./match-engine";

const product = {
  id: "synthetic-product",
  channel_scope: "synthetic-channel",
  amount_kind: "loan_cash",
};
const rule: Rule = {
  id: "synthetic-rule",
  product_id: product.id,
  rule_key: "min_score",
  bureau: "transunion",
  score_model: "FICO 8",
  lookback_months: null,
  threshold: 650,
  source_tier: "verified_primary",
  source_title: "Synthetic evidence",
  source_url: "https://example.com",
  verified_on: "2026-11-01",
  stale_after_days: 90,
};
const profile = (["transunion", "experian", "equifax"] as const).map((bureau) => ({
  bureau,
  scores: [{ model: "FICO 8", value: 700 }],
  summaries: [],
  attestedOwnedUtilization: null,
  verifiedSummaryCount: 0,
  totalSummaryCount: 0,
  characteristics: null,
}));

describe("report-to-estimator integration", () => {
  it("separates exact product, policy and report characteristics", () => {
    const scope = reportEstimationScope(product, [rule], profile, "individual")!;
    expect(scope.productId).toBe(product.id);
    expect(scope).toEqual(
      reportEstimationScope(product, [rule], [...profile].reverse(), "individual"),
    );
    expect(
      reportEstimationScope(product, [{ ...rule, threshold: 680 }], profile, "individual")
        ?.policyVersion,
    ).not.toBe(scope.policyVersion);
    expect(
      reportEstimationScope(
        product,
        [rule],
        [{ ...profile[0]!, scores: [{ model: "FICO 8", value: 710 }] }, ...profile.slice(1)],
        "individual",
      )?.cohortKey,
    ).not.toBe(scope.cohortKey);
    expect(reportEstimationScope(product, [rule], profile, "unknown")).toBeNull();
    expect(reportEstimationScope(product, [rule], profile.slice(1), "individual")).toBeNull();
    expect(
      reportEstimationScope({ ...product, channel_scope: null }, [rule], profile, "individual"),
    ).toBeNull();
    expect(reportEstimationScope(product, [], profile, "individual")).toBeNull();
  });

  it("runs a supplied synthetic cohort offline but cannot publish the result as approval odds", () => {
    const scope = reportEstimationScope(product, [rule], profile, "individual")!;
    const observations: HistoricalObservation[] = Array.from({ length: 150 }, (_, index) => {
      const later = index >= 100;
      const approved = index % 5 < 3;
      return {
        ...scope,
        observationId: `synthetic-observation-${index}`,
        applicantKey: `synthetic-applicant-${index}`,
        snapshotAt: later ? "2026-07-01T00:00:00.000Z" : "2026-01-01T00:00:00.000Z",
        submittedAt: later ? "2026-07-02T00:00:00.000Z" : "2026-01-02T00:00:00.000Z",
        decidedAt: later ? "2026-07-03T00:00:00.000Z" : "2026-01-03T00:00:00.000Z",
        decision: approved ? "approved" : "denied",
        approvedAmount: approved ? 5000 : null,
      };
    });
    const result = evaluateReportEstimation(scope, {
      observations,
      splitAt: "2026-06-01T00:00:00.000Z",
      evaluatedAt: "2026-11-29T00:00:00.000Z",
    });
    expect(result.offline?.approval?.probability).toBe(0.6);
    expect(result.offline?.funding?.median).toBe(5000);
    expect(result.approvalProbability).toBeNull();
    expect(result.estimatedLoanAmount).toBeNull();
    expect(evaluateReportEstimation(scope).status).toBe("source_not_connected");
  });
});

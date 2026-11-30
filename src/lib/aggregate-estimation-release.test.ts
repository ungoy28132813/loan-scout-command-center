import { describe, expect, it } from "vitest";
import {
  estimateHistoricalCohort,
  type HistoricalObservation,
} from "./historical-cohort-estimator";
import { evaluateRule, type Facts, type Rule } from "./match-engine";
import { reportCreditProfile } from "./report-credit-profile";
import {
  assessReportAggregateScope,
  reportAggregateScope,
  reportEstimationPresentation,
} from "./report-estimation-integration";
import { auditAggregateRegistry, type AggregateModelRelease } from "./aggregate-estimation-release";
import { prepareAggregateModelCandidate } from "./aggregate-model-candidate";

const now = new Date("2026-11-29T12:00:00Z");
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
function scopeFor(value = 701, policy = rule, experianValue = value) {
  const facts: Facts = {
    scores: (["transunion", "experian", "equifax"] as const).map((bureau) => ({
      bureau,
      model: "FICO 8",
      value: bureau === "experian" ? experianValue : value,
    })),
    bureau: {},
    answers: {},
    criticalWarnings: [],
    applicationMode: "individual",
  };
  const profile = reportCreditProfile(facts).map((row) => ({ ...row, characteristics: null }));
  return reportAggregateScope(
    product,
    [policy],
    profile,
    "individual",
    [evaluateRule(policy, facts, now)],
    now,
  );
}
const scope = scopeFor()!;
const observations: HistoricalObservation[] = Array.from({ length: 150 }, (_, index) => {
  const later = index >= 100;
  const approved = index % 5 < 3;
  return {
    ...scope,
    observationId: `synthetic-${index}`,
    applicantKey: `synthetic-applicant-${index}`,
    snapshotAt: later ? "2026-07-01T00:00:00.000Z" : "2026-01-01T00:00:00.000Z",
    submittedAt: later ? "2026-07-02T00:00:00.000Z" : "2026-01-02T00:00:00.000Z",
    decidedAt: later ? "2026-07-03T00:00:00.000Z" : "2026-01-03T00:00:00.000Z",
    decision: approved ? "approved" : "denied",
    approvedAmount: approved ? 5000 : null,
  };
});
const fitted = estimateHistoricalCohort(
  observations,
  scope,
  "2026-06-01T00:00:00.000Z",
  "2026-11-29T00:00:00.000Z",
);
// This release exists ONLY inside this synthetic test; it is never in the production registry.
const release: AggregateModelRelease = {
  scope,
  releaseId: "synthetic-test",
  dataOrigin: "authorized_aggregate",
  reviewStatus: "released",
  reviewRef: "synthetic-test-only",
  evaluatedOn: "2026-11-29",
  reviewedOn: "2026-11-29",
  expiresOn: "2026-12-29",
  trainCount: fitted.trainCount,
  holdoutCount: fitted.holdoutCount,
  approval: fitted.approval!,
  funding: fitted.funding,
};

describe("aggregate estimation release integration", () => {
  it("groups nearby scores without retaining the exact individual profile", () => {
    expect(scopeFor(701)?.cohortKey).toEqual(scopeFor(710)?.cohortKey);
    expect(scopeFor(751)?.cohortKey).not.toEqual(scope.cohortKey);
    expect(scopeFor(701, rule, 751)?.cohortKey).not.toEqual(scope.cohortKey);
    expect(scope.cohortKey).not.toContain("701");
    expect(scopeFor(600)).toBeNull();
    expect(scopeFor(701, { ...rule, verified_on: "2026-01-01" })).toBeNull();
  });

  it("uses the empty production registry without making up numbers", () => {
    expect(reportEstimationPresentation(scope, now)).toMatchObject({
      status: "no_released_model",
      approvalProbability: null,
      estimatedLoanAmount: null,
    });
  });

  it("connects the statistical result to the live presentation contract", () => {
    expect(reportEstimationPresentation(scope, now, [release])).toMatchObject({
      status: "released_model",
      approvalProbability: 0.6,
      estimatedLoanAmount: { lower: 5000, median: 5000, upper: 5000 },
      estimatedCreditLimit: null,
    });
  });

  it("does not substitute a model across score bands or policy versions", () => {
    expect(reportEstimationPresentation(scopeFor(751), now, [release]).status).toBe(
      "no_released_model",
    );
    expect(
      reportEstimationPresentation(scopeFor(701, { ...rule, threshold: 680 }), now, [release])
        .status,
    ).toBe("no_released_model");
  });

  it("rejects duplicate, expired and internally inconsistent releases", () => {
    expect(reportEstimationPresentation(scope, now, [release, release]).status).toBe(
      "release_conflict",
    );
    expect(
      reportEstimationPresentation(scope, new Date("2026-12-30"), [release]).approvalProbability,
    ).toBeNull();
    const altered = { ...release, approval: { ...release.approval, brier: 0 } };
    expect(reportEstimationPresentation(scope, now, [altered]).status).toBe("release_invalid");
  });

  it("withholds contradictory funding without turning a catalog maximum into an offer", () => {
    const result = reportEstimationPresentation(scope, now, [release], { min: 1000, max: 3000 });
    expect(result.approvalProbability).toBe(0.6);
    expect(result.estimatedLoanAmount).toBeNull();
  });
});

describe("aggregate model candidate preparation", () => {
  const input = {
    scope,
    observations: observations.map((row) => ({
      scope,
      observationId: row.observationId,
      applicantKey: row.applicantKey,
      snapshotAt: row.snapshotAt,
      submittedAt: row.submittedAt,
      decidedAt: row.decidedAt,
      decision: row.decision,
      approvedAmount: row.approvedAmount,
    })),
    splitAt: "2026-06-01T00:00:00.000Z",
    evaluatedAt: "2026-11-29T00:00:00.000Z",
  };

  it("produces aggregate-only pending review output from a valid synthetic cohort", () => {
    const result = prepareAggregateModelCandidate(input, now);
    expect(result).toMatchObject({
      status: "pending_review",
      candidate: {
        reviewStatus: "pending_review",
        trainCount: 100,
        holdoutCount: 50,
        approval: { probability: 0.6 },
        funding: { median: 5000 },
      },
    });
    const serialized = JSON.stringify(result);
    expect(serialized).not.toContain("synthetic-applicant-");
    expect(serialized).not.toContain("observationId");
    expect(serialized).not.toContain("snapshotAt");
    expect(serialized).not.toContain("reviewedOn");
    expect(serialized).not.toContain("authorized_aggregate");
    expect(
      reportEstimationPresentation(scope, now, [
        result.candidate as unknown as AggregateModelRelease,
      ]).status,
    ).toBe("release_invalid");
  });

  it("rejects invalid and non-aggregate keys, extra applicant fields and mixed scopes", () => {
    for (const altered of [
      { ...input, scope: { ...scope, cohortKey: "exact-private-profile" } },
      { ...input, observations: [{ ...input.observations[0], rawReport: "synthetic" }] },
      {
        ...input,
        observations: [
          { ...input.observations[0], scope: { ...scope, productId: "other-product" } },
        ],
      },
      { ...input, evaluatedAt: "2026-12-01T00:00:00.000Z" },
    ]) {
      expect(prepareAggregateModelCandidate(altered, now).status).toBe("invalid_input");
    }
    expect(prepareAggregateModelCandidate({ ...input, observations: [] }, now).status).toBe(
      "withheld",
    );
  });

  it("rejects malformed release metadata without throwing or leaking extra fields", () => {
    for (const altered of [
      { ...release, reviewRef: null },
      { ...release, applicantKey: "synthetic-private-field" },
      { ...release, approval: { ...release.approval, interval95: [0.1] } },
    ]) {
      expect(
        reportEstimationPresentation(scope, now, [altered as unknown as AggregateModelRelease])
          .approvalProbability,
      ).toBeNull();
    }
    expect(
      reportEstimationPresentation(scope, now, [null as unknown as AggregateModelRelease])
        .approvalProbability,
    ).toBeNull();
  });
});

describe("complete aggregate registry audit", () => {
  it("distinguishes empty, active and expired registries", () => {
    expect(auditAggregateRegistry([], now)).toEqual({
      total: 0,
      active: 0,
      expired: 0,
      invalid: 0,
      conflicts: 0,
    });
    expect(auditAggregateRegistry([release], now).active).toBe(1);
    expect(auditAggregateRegistry([release], new Date("2026-12-30")).expired).toBe(1);
  });

  it("rejects duplicate scopes, IDs, invalid metadata and invalid funding", () => {
    expect(auditAggregateRegistry([release, release], now).conflicts).toBe(1);
    expect(
      auditAggregateRegistry([release, { ...release, scope: scopeFor(751)! }], now).conflicts,
    ).toBe(1);
    expect(auditAggregateRegistry([{ ...release, reviewRef: null }], now).invalid).toBe(1);
    expect(
      auditAggregateRegistry([{ ...release, funding: { ...release.funding!, lower: 10000 } }], now)
        .invalid,
    ).toBe(1);
  });
});

describe("estimation readiness diagnostics", () => {
  const facts: Facts = {
    scores: (["transunion", "experian", "equifax"] as const).map((bureau) => ({
      bureau,
      model: "FICO 8",
      value: 701,
    })),
    bureau: {},
    answers: {},
    criticalWarnings: [],
    applicationMode: "individual",
  };
  const profile = reportCreditProfile(facts).map((row) => ({ ...row, characteristics: null }));
  const conditions = [evaluateRule(rule, facts, now)];

  it("returns the same validated scope as the model lookup", () => {
    expect(
      assessReportAggregateScope(product, [rule], profile, "individual", conditions, now),
    ).toEqual({ scope, reason: null });
  });

  it("distinguishes missing policy, report data and application type", () => {
    expect(assessReportAggregateScope(product, [], profile, "individual", [], now).reason).toBe(
      "no_current_primary_rule",
    );
    expect(
      assessReportAggregateScope(product, [rule], profile.slice(1), "individual", conditions, now)
        .reason,
    ).toBe("report_scores_incomplete");
    expect(
      assessReportAggregateScope(product, [rule], profile, "unknown", conditions, now).reason,
    ).toBe("application_mode_unknown");
  });

  it("withholds a stale policy and missing exact score comparison", () => {
    expect(
      assessReportAggregateScope(
        product,
        [{ ...rule, verified_on: "2026-01-01" }],
        profile,
        "individual",
        conditions,
        now,
      ).reason,
    ).toBe("policy_not_current");
    expect(assessReportAggregateScope(product, [rule], profile, "individual", [], now).reason).toBe(
      "exact_score_unavailable",
    );
  });
});

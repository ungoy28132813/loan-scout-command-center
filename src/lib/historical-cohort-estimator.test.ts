import { describe, expect, it } from "vitest";
import {
  estimateHistoricalCohort,
  type EstimationScope,
  type HistoricalObservation,
} from "./historical-cohort-estimator";

const scope: EstimationScope = {
  productId: "synthetic-product",
  policyVersion: "synthetic-policy-v1",
  channel: "synthetic-channel",
  cohortVersion: "synthetic-cohort-v1",
  cohortKey: "synthetic-credit-profile",
  amountKind: "credit_limit",
};
const split = "2026-06-01T00:00:00.000Z";
const end = "2026-11-29T00:00:00.000Z";

function period(
  prefix: string,
  count: number,
  approved: number,
  later: boolean,
  amount = 5000,
): HistoricalObservation[] {
  return Array.from({ length: count }, (_, i) => ({
    ...scope,
    observationId: `${prefix}-${i}`,
    applicantKey: `synthetic-applicant-${prefix}-${i}`,
    snapshotAt: later ? "2026-07-01T00:00:00.000Z" : "2026-01-01T00:00:00.000Z",
    submittedAt: later ? "2026-07-02T00:00:00.000Z" : "2026-01-02T00:00:00.000Z",
    decidedAt: later ? "2026-07-03T00:00:00.000Z" : "2026-01-03T00:00:00.000Z",
    decision: i < approved ? "approved" : "denied",
    approvedAmount: i < approved ? amount : null,
  }));
}
const earlier = period("train", 100, 60, false);
const later = period("holdout", 50, 30, true);
const run = (rows: HistoricalObservation[]) => estimateHistoricalCohort(rows, scope, split, end);

describe("historical cohort estimator", () => {
  it("computes a historical frequency, interval and conditional approved funding range", () => {
    const result = run([...earlier, ...later]);
    expect(result.approval?.probability).toBe(0.6);
    expect(result.approval?.interval95[0]).toBeLessThan(0.6);
    expect(result.approval?.interval95[1]).toBeGreaterThan(0.6);
    expect(result.approval?.brier).toBeCloseTo(0.24);
    expect(result.approval?.calibrationGap).toBe(0);
    expect(result.funding).toMatchObject({
      kind: "credit_limit",
      lower: 5000,
      median: 5000,
      upper: 5000,
      holdoutCoverage: 1,
    });
    expect(result.liveReleaseAuthorized).toBe(false);
  });

  it("never produces a number for an empty or sparse dataset", () => {
    for (const rows of [[], earlier, [...earlier.slice(0, 99), ...later]]) {
      const result = run(rows);
      expect(result.approval).toBeNull();
      expect(result.funding).toBeNull();
    }
  });

  it("does not mix another product, channel, policy, cohort or funding type", () => {
    for (const patch of [
      { productId: "other" },
      { policyVersion: "other" },
      { channel: "other" },
      { cohortVersion: "other" },
      { cohortKey: "other" },
      { amountKind: "loan_cash" as const },
    ]) {
      const result = run([...earlier, ...later.map((row) => ({ ...row, ...patch }))]);
      expect(result.holdoutCount).toBe(0);
      expect(result.approval).toBeNull();
    }
  });

  it("rejects applicant overlap, duplicate observations and future or post-submission data", () => {
    for (const patch of [
      { applicantKey: earlier[0]!.applicantKey },
      { observationId: earlier[0]!.observationId },
      { snapshotAt: "2026-07-03T00:00:00.000Z" },
      { decidedAt: "2026-12-01T00:00:00.000Z" },
      { decidedAt: "not-a-date" },
      { approvedAmount: Infinity },
      { decision: "denied" as const, approvedAmount: 5000 },
    ]) {
      const result = run([...earlier, { ...later[0]!, ...patch }, ...later.slice(1)]);
      expect(result.approval).toBeNull();
    }
  });

  it("excludes submissions that straddle the temporal split", () => {
    const spanning = {
      ...later[0]!,
      observationId: "spanning",
      applicantKey: "spanning",
      submittedAt: "2026-05-30T00:00:00.000Z",
      snapshotAt: "2026-05-29T00:00:00.000Z",
    };
    const result = run([...earlier, ...later, spanning]);
    expect(result.trainCount).toBe(100);
    expect(result.holdoutCount).toBe(50);
  });

  it("withholds approval estimates when the later approval frequency drifts", () => {
    const result = run([...earlier, ...period("shift", 50, 15, true)]);
    expect(result.approval).toBeNull();
    expect(result.reason).toContain("did not hold");
  });

  it("withholds funding independently when approved amounts are missing or unstable", () => {
    const missing = run([
      ...earlier,
      { ...later[0]!, approvedAmount: null },
      ...later.slice(1),
    ]);
    expect(missing.approval?.probability).toBe(0.6);
    expect(missing.funding).toBeNull();
    const shift = run([...earlier, ...period("shift", 50, 30, true, 9000)]);
    expect(shift.approval?.probability).toBe(0.6);
    expect(shift.funding).toBeNull();
  });

  it("does not infer a probability from a single observed class", () => {
    expect(run([...period("single", 100, 100, false), ...later]).approval).toBeNull();
  });
});

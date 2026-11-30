/**
 * Offline statistical core. Observations must be supplied by a future authorized,
 * immutable snapshot pipeline. Do not feed mutable application rows directly.
 * No credit policy, score band, or probability is inferred from a credit report.
 */
export interface EstimationScope {
  productId: string;
  policyVersion: string;
  channel: string;
  cohortVersion: string;
  cohortKey: string;
  amountKind: "credit_limit" | "loan_cash";
}

export interface HistoricalObservation extends EstimationScope {
  observationId: string;
  applicantKey: string;
  snapshotAt: string;
  submittedAt: string;
  decidedAt: string;
  decision: "approved" | "denied";
  approvedAmount: number | null;
}

// Conservative engineering floors, not lender criteria or statistical guarantees.
const minimumTrain = 100;
const minimumHoldout = 50;
const minimumClass = 10;
const minimumAmountsTrain = 50;
const minimumAmountsHoldout = 30;
const maximumCalibrationGap = 0.1;
const minimumRangeCoverage = 0.7;

function sameScope(a: EstimationScope, b: EstimationScope) {
  return (
    a.productId === b.productId &&
    a.policyVersion === b.policyVersion &&
    a.channel === b.channel &&
    a.cohortVersion === b.cohortVersion &&
    a.cohortKey === b.cohortKey &&
    a.amountKind === b.amountKind
  );
}

function validScope(scope: EstimationScope) {
  return (
    [
      scope.productId,
      scope.policyVersion,
      scope.channel,
      scope.cohortVersion,
      scope.cohortKey,
    ].every((value) => typeof value === "string" && value.trim().length > 0) &&
    (scope.amountKind === "credit_limit" || scope.amountKind === "loan_cash")
  );
}

function timestamp(value: string) {
  const time = Date.parse(value);
  return Number.isFinite(time) && new Date(time).toISOString() === value ? time : NaN;
}

const rate = (rows: HistoricalObservation[]) =>
  rows.filter((row) => row.decision === "approved").length / rows.length;
const bothClasses = (rows: HistoricalObservation[]) =>
  rows.filter((row) => row.decision === "approved").length >= minimumClass &&
  rows.filter((row) => row.decision === "denied").length >= minimumClass;

function quantile(sorted: number[], percentile: number) {
  const index = (sorted.length - 1) * percentile;
  const lower = Math.floor(index);
  const upper = Math.ceil(index);
  return sorted[lower]! + (sorted[upper]! - sorted[lower]!) * (index - lower);
}

function wilson(p: number, n: number): [number, number] {
  const z = 1.96;
  const denominator = 1 + (z * z) / n;
  const center = (p + (z * z) / (2 * n)) / denominator;
  const radius = (z * Math.sqrt((p * (1 - p)) / n + (z * z) / (4 * n * n))) / denominator;
  return [Math.max(0, center - radius), Math.min(1, center + radius)];
}

function amounts(rows: HistoricalObservation[]) {
  return rows
    .filter((row) => row.decision === "approved" && row.approvedAmount != null)
    .map((row) => row.approvedAmount!)
    .sort((a, b) => a - b);
}

export type HistoricalEstimate = {
  approval: {
    probability: number;
    interval95: [number, number];
    holdoutRate: number;
    calibrationGap: number;
    brier: number;
  } | null;
  funding: {
    kind: EstimationScope["amountKind"];
    lower: number;
    median: number;
    upper: number;
    holdoutCoverage: number;
    trainApprovedAmounts: number;
    holdoutApprovedAmounts: number;
  } | null;
  trainCount: number;
  holdoutCount: number;
  reason: string | null;
  fundingReason: string | null;
  // Offline output is never permission to display an individualized live prediction.
  liveReleaseAuthorized: false;
};

/**
 * Fit a historical cohort on an earlier period and check it on a later period.
 * Require exact product/channel/policy/cohort versions; reject duplicate applicants
 * rather than treating repeat applications as independent observations.
 * Funding is conditional on approval, NOT an affordable or recommended request.
 */
export function estimateHistoricalCohort(
  observations: readonly HistoricalObservation[],
  scope: EstimationScope,
  splitAt: string,
  evaluatedAt: string,
): HistoricalEstimate {
  const empty: HistoricalEstimate = {
    approval: null,
    funding: null,
    trainCount: 0,
    holdoutCount: 0,
    reason: null,
    fundingReason: "No validated approval cohort.",
    liveReleaseAuthorized: false,
  };
  const split = timestamp(splitAt);
  const end = timestamp(evaluatedAt);
  if (!validScope(scope) || !Number.isFinite(split) || !Number.isFinite(end) || split >= end)
    return { ...empty, reason: "Invalid scope or evaluation window." };

  const train: HistoricalObservation[] = [];
  const holdout: HistoricalObservation[] = [];
  const ids = new Set<string>();
  const applicants = new Set<string>();
  for (const row of observations) {
    if (!sameScope(row, scope)) continue;
    const snapshot = timestamp(row.snapshotAt);
    const submitted = timestamp(row.submittedAt);
    const decided = timestamp(row.decidedAt);
    if (
      !row.observationId ||
      !row.applicantKey ||
      ids.has(row.observationId) ||
      applicants.has(row.applicantKey) ||
      ![snapshot, submitted, decided].every(Number.isFinite) ||
      snapshot > submitted ||
      submitted > decided ||
      decided > end ||
      !["approved", "denied"].includes(row.decision) ||
      (row.approvedAmount != null &&
        (!Number.isFinite(row.approvedAmount) ||
          row.approvedAmount <= 0 ||
          row.decision !== "approved"))
    )
      return { ...empty, reason: "Invalid, repeated or temporally inconsistent observation." };
    ids.add(row.observationId);
    applicants.add(row.applicantKey);
    if (decided < split) train.push(row);
    else if (submitted >= split) holdout.push(row);
    // Applications spanning the split are excluded to prevent leakage.
  }
  const result = { ...empty, trainCount: train.length, holdoutCount: holdout.length };
  if (
    train.length < minimumTrain ||
    holdout.length < minimumHoldout ||
    !bothClasses(train) ||
    !bothClasses(holdout)
  )
    return { ...result, reason: "Insufficient independent approvals and denials in both periods." };

  const probability = rate(train);
  const holdoutRate = rate(holdout);
  const calibrationGap = Math.abs(probability - holdoutRate);
  const brier =
    holdout.reduce(
      (sum, row) => sum + (probability - Number(row.decision === "approved")) ** 2,
      0,
    ) / holdout.length;
  if (calibrationGap > maximumCalibrationGap)
    return { ...result, reason: "Historical approval frequency did not hold in the later period." };

  const approval = {
    probability,
    interval95: wilson(probability, train.length),
    holdoutRate,
    calibrationGap,
    brier,
  };
  const approved = { ...result, approval };
  const fitAmounts = amounts(train);
  const testAmounts = amounts(holdout);
  if (
    fitAmounts.length < minimumAmountsTrain ||
    testAmounts.length < minimumAmountsHoldout ||
    fitAmounts.length !== train.filter((row) => row.decision === "approved").length ||
    testAmounts.length !== holdout.filter((row) => row.decision === "approved").length
  )
    return {
      ...approved,
      fundingReason: "Insufficient or incomplete approved amounts in either period.",
    };

  const lower = quantile(fitAmounts, 0.1);
  const median = quantile(fitAmounts, 0.5);
  const upper = quantile(fitAmounts, 0.9);
  const holdoutCoverage =
    testAmounts.filter((value) => value >= lower && value <= upper).length / testAmounts.length;
  if (holdoutCoverage < minimumRangeCoverage)
    return { ...approved, fundingReason: "Funding range did not hold in the later period." };

  return {
    ...approved,
    funding: {
      kind: scope.amountKind,
      lower,
      median,
      upper,
      holdoutCoverage,
      trainApprovedAmounts: fitAmounts.length,
      holdoutApprovedAmounts: testAmounts.length,
    },
    fundingReason: null,
  };
}

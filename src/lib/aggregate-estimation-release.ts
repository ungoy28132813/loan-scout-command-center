import type { EstimationScope, HistoricalEstimate } from "./historical-cohort-estimator";

import { aggregateCohortVersion, aggregateReleaseSchema } from "./aggregate-artifact-schema";
export { aggregateCohortVersion } from "./aggregate-artifact-schema";

type Approval = NonNullable<HistoricalEstimate["approval"]>;
type Funding = NonNullable<HistoricalEstimate["funding"]>;

export interface AggregateModelRelease {
  scope: EstimationScope;
  releaseId: string;
  dataOrigin: "authorized_aggregate";
  reviewStatus: "released";
  reviewRef: string;
  evaluatedOn: string;
  reviewedOn: string;
  expiresOn: string;
  trainCount: number;
  holdoutCount: number;
  approval: Approval;
  funding: Funding | null;
}

export type FundingInterval = Pick<Funding, "lower" | "median" | "upper">;

const day = 86_400_000;
const fraction = (value: number) => Number.isFinite(value) && value >= 0 && value <= 1;
const close = (a: number, b: number) => Math.abs(a - b) < 1e-8;
const positive = (value: number) => Number.isFinite(value) && value > 0;

function date(value: string) {
  const time = Date.parse(value);
  return /^\d{4}-\d{2}-\d{2}$/.test(value) &&
    Number.isFinite(time) &&
    new Date(time).toISOString().slice(0, 10) === value
    ? time
    : NaN;
}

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

function classCount(rate: number, count: number) {
  const approved = Math.round(rate * count);
  return close(rate * count, approved) && approved >= 10 && count - approved >= 10
    ? approved
    : null;
}

function wilson(p: number, n: number): [number, number] {
  const z = 1.96;
  const denominator = 1 + (z * z) / n;
  const center = (p + (z * z) / (2 * n)) / denominator;
  const radius = (z * Math.sqrt((p * (1 - p)) / n + (z * z) / (4 * n * n))) / denominator;
  return [Math.max(0, center - radius), Math.min(1, center + radius)];
}

/** Validate aggregate model metadata and internal arithmetic, not the underlying
 * dataset. Independent data review is required before a release is registered.
 */
function validApproval(model: AggregateModelRelease, now: Date) {
  const evaluated = date(model.evaluatedOn);
  const reviewed = date(model.reviewedOn);
  const expires = date(model.expiresOn);
  if (
    model.scope.cohortVersion !== aggregateCohortVersion ||
    model.reviewStatus !== "released" ||
    model.dataOrigin !== "authorized_aggregate" ||
    !model.releaseId.trim() ||
    !model.reviewRef.trim() ||
    ![evaluated, reviewed, expires, now.getTime()].every(Number.isFinite) ||
    evaluated > reviewed ||
    reviewed > now.getTime() ||
    expires < reviewed ||
    expires - evaluated > 90 * day ||
    now.getTime() >= expires + day ||
    !Number.isSafeInteger(model.trainCount) ||
    !Number.isSafeInteger(model.holdoutCount) ||
    model.trainCount < 100 ||
    model.holdoutCount < 50
  )
    return false;
  const a = model.approval;
  if (
    !a ||
    !fraction(a.probability) ||
    !fraction(a.holdoutRate) ||
    !fraction(a.calibrationGap) ||
    !fraction(a.brier) ||
    classCount(a.probability, model.trainCount) == null ||
    classCount(a.holdoutRate, model.holdoutCount) == null ||
    !close(a.calibrationGap, Math.abs(a.probability - a.holdoutRate)) ||
    a.calibrationGap > 0.1 ||
    !close(
      a.brier,
      a.holdoutRate * (1 - a.probability) ** 2 + (1 - a.holdoutRate) * a.probability ** 2,
    ) ||
    !Array.isArray(a.interval95) ||
    a.interval95.length !== 2
  )
    return false;
  const interval = wilson(a.probability, model.trainCount);
  return close(a.interval95[0], interval[0]) && close(a.interval95[1], interval[1]);
}

function validFunding(model: AggregateModelRelease, bounds?: { min: number; max: number } | null) {
  const f = model.funding;
  if (
    !f ||
    f.kind !== model.scope.amountKind ||
    ![f.lower, f.median, f.upper].every(positive) ||
    f.lower > f.median ||
    f.median > f.upper ||
    !fraction(f.holdoutCoverage) ||
    f.holdoutCoverage < 0.7 ||
    f.trainApprovedAmounts !== classCount(model.approval.probability, model.trainCount) ||
    f.holdoutApprovedAmounts !== classCount(model.approval.holdoutRate, model.holdoutCount) ||
    f.trainApprovedAmounts < 50 ||
    f.holdoutApprovedAmounts < 30 ||
    !close(
      f.holdoutCoverage * f.holdoutApprovedAmounts,
      Math.round(f.holdoutCoverage * f.holdoutApprovedAmounts),
    )
  )
    return null;
  if (bounds && (f.lower < bounds.min || f.upper > bounds.max)) return null;
  return { lower: f.lower, median: f.median, upper: f.upper };
}

/** Only reviewed aggregate releases can feed the live presentation. No client
 * records, synthetic outcomes or mutable application rows are read here.
 */
export function selectAggregateModel(
  scope: EstimationScope | null,
  releases: readonly AggregateModelRelease[],
  now: Date,
  bounds?: { min: number; max: number } | null,
) {
  if (!scope || scope.cohortVersion !== aggregateCohortVersion)
    return { status: "scope_unavailable" as const, model: null, funding: null };
  const candidates = releases.filter(
    (release) => release?.scope && sameScope(release.scope, scope),
  );
  if (!candidates.length)
    return { status: "no_released_model" as const, model: null, funding: null };
  if (candidates.length !== 1)
    return { status: "release_conflict" as const, model: null, funding: null };
  const parsed = aggregateReleaseSchema.safeParse(candidates[0]);
  if (!parsed.success || !validApproval(parsed.data, now))
    return { status: "release_invalid" as const, model: null, funding: null };
  const model: AggregateModelRelease = parsed.data;
  return { status: "released_model" as const, model, funding: validFunding(model, bounds) };
}

/** Audit the entire static registry, including models not matched by the current
 * report. Expired releases are counted separately; malformed data or duplicates
 * must not be shipped. Do not return model keys or applicant-derived data.
 */
export function auditAggregateRegistry(releases: readonly unknown[], now: Date) {
  let invalid = 0;
  let expired = 0;
  let active = 0;
  let conflicts = 0;
  const ids = new Set<string>();
  const scopes: EstimationScope[] = [];
  for (const entry of releases) {
    const parsed = aggregateReleaseSchema.safeParse(entry);
    if (!parsed.success) {
      invalid++;
      continue;
    }
    const model: AggregateModelRelease = parsed.data;
    if (ids.has(model.releaseId) || scopes.some((scope) => sameScope(scope, model.scope))) {
      conflicts++;
    }
    ids.add(model.releaseId);
    scopes.push(model.scope);
    const reviewed = date(model.reviewedOn);
    if (
      !Number.isFinite(now.getTime()) ||
      reviewed > now.getTime() ||
      !validApproval(model, new Date(reviewed)) ||
      (model.funding != null && !validFunding(model))
    ) {
      invalid++;
    } else if (now.getTime() >= date(model.expiresOn) + day) {
      expired++;
    } else {
      active++;
    }
  }
  return { total: releases.length, active, expired, invalid, conflicts };
}

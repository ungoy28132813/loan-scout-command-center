import {
  estimateHistoricalCohort,
  type EstimationScope,
  type HistoricalObservation,
} from "./historical-cohort-estimator";
import { sameScoreModel, type Rule, type Condition } from "./match-engine";
import {
  aggregateCohortVersion,
  selectAggregateModel,
  type AggregateModelRelease,
} from "./aggregate-estimation-release";
import { releasedEstimationModels } from "./released-estimation-models";
import type { reportCreditProfile } from "./report-credit-profile";
import type { attestedCreditCharacteristics } from "./attested-credit-characteristics";

type Profile = ReturnType<typeof reportCreditProfile>[number] & {
  characteristics: ReturnType<typeof attestedCreditCharacteristics>;
};

type Product = {
  id: string;
  channel_scope: string | null;
  amount_kind: string;
};

export interface OfflineCohort {
  observations: readonly HistoricalObservation[];
  splitAt: string;
  evaluatedAt: string;
}

// A versioned exact-profile baseline, not a trained similarity model. No raw PDF,
// personal identifiers or externally supplied questionnaire answers enter the key.
// Keep it in process; never log or publish the profile or key.
export function reportEstimationScope(
  product: Product,
  rules: readonly Rule[],
  profile: readonly Profile[],
  scenario: "unknown" | "individual",
): EstimationScope | null {
  if (
    scenario !== "individual" ||
    !product.channel_scope?.trim() ||
    !["loan_cash", "credit_limit"].includes(product.amount_kind) ||
    profile.length !== 3 ||
    new Set(profile.map((row) => row.bureau)).size !== 3 ||
    profile.some((row) => !row.scores.some((score) => score.value != null))
  )
    return null;
  const applicable = rules
    .filter((rule) => rule.product_id === product.id && rule.application_mode !== "joint")
    .map((rule) =>
      JSON.stringify([
        rule.id,
        rule.rule_key,
        rule.bureau,
        rule.score_model,
        rule.lookback_months,
        rule.threshold,
        rule.text_threshold ?? null,
        rule.input_key ?? null,
        rule.application_mode ?? null,
        rule.requires_verified_facts ?? null,
        rule.source_tier,
        rule.source_url,
        rule.verified_on,
        rule.effective_date ?? null,
        rule.stale_after_days,
      ]),
    )
    .sort();
  if (!applicable.length) return null;
  const cohortKey = JSON.stringify(
    profile
      .map((row) => [
        row.bureau,
        row.scores.map((score) => JSON.stringify([score.model, score.value])).sort(),
        row.summaries.map((field) => JSON.stringify([field.key, field.value])).sort(),
        row.attestedOwnedUtilization,
        row.characteristics
          ? Object.entries(row.characteristics).sort(([a], [b]) => a.localeCompare(b))
          : null,
      ])
      .sort((a, b) => String(a[0]).localeCompare(String(b[0]))),
  );
  return {
    productId: product.id,
    policyVersion: JSON.stringify(applicable),
    channel: product.channel_scope,
    cohortVersion: "report-exact-profile-individual-v1",
    cohortKey,
    amountKind: product.amount_kind as EstimationScope["amountKind"],
  };
}

/** The offline estimator can be exercised end to end without exposing research
 * estimates to applicants. No mutable application rows are loaded in production.
 */
export function evaluateReportEstimation(scope: EstimationScope | null, cohort?: OfflineCohort) {
  const result =
    scope && cohort
      ? estimateHistoricalCohort(cohort.observations, scope, cohort.splitAt, cohort.evaluatedAt)
      : null;
  return {
    status: !scope
      ? ("scope_unavailable" as const)
      : !cohort
        ? ("source_not_connected" as const)
        : ("offline_only" as const),
    offline: result,
    approvalProbability: null,
    estimatedCreditLimit: null,
    estimatedLoanAmount: null,
  };
}

/** Coarse aggregate grouping for approved statistical releases, not lender cutoffs.
 * Only use an actual, current, exact bureau/model score requirement. Never persist
 * the exact-profile key used by the older offline benchmark.
 */
export function reportAggregateScope(
  product: Product,
  rules: readonly Rule[],
  profile: readonly Profile[],
  scenario: "unknown" | "individual",
  conditions: readonly Condition[],
  now: Date,
): EstimationScope | null {
  const primary = rules.filter(
    (rule) =>
      rule.product_id === product.id &&
      rule.source_tier === "verified_primary" &&
      rule.application_mode !== "joint",
  );
  const validDate = (value: string) =>
    /^\d{4}-\d{2}-\d{2}$/.test(value) &&
    Number.isFinite(Date.parse(value)) &&
    new Date(value).toISOString().slice(0, 10) === value;
  if (
    !Number.isFinite(now.getTime()) ||
    !primary.length ||
    primary.some(
      (rule) =>
        !validDate(rule.verified_on) ||
        Date.parse(rule.verified_on) > now.getTime() ||
        !Number.isFinite(rule.stale_after_days) ||
        rule.stale_after_days <= 0 ||
        now.getTime() - Date.parse(rule.verified_on) > rule.stale_after_days * 86_400_000 ||
        (rule.effective_date != null &&
          (!validDate(rule.effective_date) || Date.parse(rule.effective_date) > now.getTime())),
    ) ||
    conditions.some((condition) => condition.stale || condition.outcome === "fail")
  )
    return null;
  const scope = reportEstimationScope(product, primary, profile, scenario);
  if (!scope) return null;
  const scoreRules = primary.filter((rule) => rule.rule_key === "min_score");
  if (!scoreRules.length) return null;
  const groups: string[] = [];
  for (const rule of scoreRules) {
    const row = profile.find((entry) => entry.bureau === rule.bureau);
    if (
      !row ||
      !rule.score_model ||
      !conditions.some(
        (condition) => condition.rule_id === rule.id && condition.outcome === "pass",
      )
    )
      return null;
    const scores = row.scores.filter((score) => sameScoreModel(score.model, rule.score_model!));
    const value = scores[0]?.value;
    if (
      value == null ||
      !Number.isSafeInteger(value) ||
      value <= 0 ||
      value > 1000 ||
      scores.some((score) => score.value !== value)
    )
      return null;
    const utilization = row.attestedOwnedUtilization;
    const inquiries = row.summaries.find((field) => field.key === "inquiries_6mo")?.value;
    const summary = (key: string) => row.summaries.find((field) => field.key === key)?.value;
    const derogatory = [
      summary("collections_count"),
      summary("chargeoffs_count"),
      summary("bankruptcy_on_file"),
      summary("delinquent_accounts_count"),
    ].map((entry) => (entry == null ? null : Number(entry > 0)));
    groups.push(
      JSON.stringify([
        row.bureau,
        rule.score_model,
        Math.floor(value / 50),
        utilization == null ? null : Math.min(4, Math.floor(utilization / 25)),
        inquiries == null ? null : Math.min(5, inquiries),
        derogatory,
      ]),
    );
  }
  return {
    ...scope,
    cohortVersion: aggregateCohortVersion,
    cohortKey: JSON.stringify([...new Set(groups)].sort()),
  };
}

export function reportEstimationPresentation(
  scope: EstimationScope | null,
  now = new Date(),
  releases: readonly AggregateModelRelease[] = releasedEstimationModels,
  bounds?: { min: number; max: number } | null,
) {
  const result = selectAggregateModel(scope, releases, now, bounds);
  return {
    status: result.status,
    approvalProbability: result.model?.approval.probability ?? null,
    approvalInterval: result.model?.approval.interval95 ?? null,
    estimatedCreditLimit: scope?.amountKind === "credit_limit" ? result.funding : null,
    estimatedLoanAmount: scope?.amountKind === "loan_cash" ? result.funding : null,
    release: result.model
      ? {
          id: result.model.releaseId,
          evaluatedOn: result.model.evaluatedOn,
          trainCount: result.model.trainCount,
          holdoutCount: result.model.holdoutCount,
        }
      : null,
  };
}

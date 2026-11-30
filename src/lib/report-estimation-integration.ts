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
import { aggregateReportFeatures } from "./report-aggregate-features";
import { aggregateScopeSchema } from "./aggregate-artifact-schema";
import { SCORE_MODELS } from "./labels";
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

export type EstimationScopeReason =
  | "application_mode_unknown"
  | "funding_kind_mismatch"
  | "product_scope_missing"
  | "report_scores_incomplete"
  | "no_current_primary_rule"
  | "policy_not_current"
  | "condition_unmet"
  | "exact_score_rule_missing"
  | "exact_score_unavailable"
  | "condition_inconsistent"
  | "scope_invalid";

type ScopeAssessment =
  { scope: EstimationScope; reason: null } | { scope: null; reason: EstimationScopeReason };

const unavailable = (reason: EstimationScopeReason): ScopeAssessment => ({ scope: null, reason });

/** Diagnose the same scope gates used by model lookup. No policy guessing,
 * questionnaire inference, or applicant identifiers in the diagnostic output.
 */
export function assessReportAggregateScope(
  product: Product,
  rules: readonly Rule[],
  profile: readonly Profile[],
  scenario: "unknown" | "individual",
  conditions: readonly Condition[],
  now: Date,
): ScopeAssessment {
  if (scenario !== "individual") return unavailable("application_mode_unknown");
  if (
    !product.channel_scope?.trim() ||
    !["loan_cash", "credit_limit"].includes(product.amount_kind)
  )
    return unavailable("product_scope_missing");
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
  if (!primary.length) return unavailable("no_current_primary_rule");
  if (
    !Number.isFinite(now.getTime()) ||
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
    conditions.some((condition) => condition.stale)
  )
    return unavailable("policy_not_current");
  if (conditions.some((condition) => condition.outcome === "fail"))
    return unavailable("condition_unmet");
  if (
    profile.length !== 3 ||
    new Set(profile.map((row) => row.bureau)).size !== 3 ||
    profile.some(
      (row) =>
        !row.scores.some(
          (score) =>
            score.value != null &&
            Number.isSafeInteger(score.value) &&
            score.value > 0 &&
            score.value <= 1000 &&
            SCORE_MODELS.some((model) => sameScoreModel(model, score.model)),
        ),
    )
  )
    return unavailable("report_scores_incomplete");
  const scoreRules = primary.filter((rule) => rule.rule_key === "min_score");
  if (
    !scoreRules.length ||
    scoreRules.some(
      (rule) =>
        !rule.bureau ||
        !rule.score_model ||
        !SCORE_MODELS.some((model) => sameScoreModel(model, rule.score_model!)),
    )
  )
    return unavailable("exact_score_rule_missing");
  for (const rule of scoreRules) {
    const row = profile.find((entry) => entry.bureau === rule.bureau);
    if (
      !row ||
      !conditions.some((condition) => condition.rule_id === rule.id && condition.outcome === "pass")
    )
      return unavailable("exact_score_unavailable");
    const scores = row.scores.filter((score) => sameScoreModel(score.model, rule.score_model!));
    const value = scores[0]?.value;
    if (
      value == null ||
      !Number.isSafeInteger(value) ||
      value <= 0 ||
      value > 1000 ||
      scores.some((score) => score.value !== value)
    )
      return unavailable("exact_score_unavailable");
  }
  const conditionStates: [string, string][] = [];
  for (const rule of primary) {
    const matched = conditions.filter((condition) => condition.rule_id === rule.id);
    if (
      matched.length !== 1 ||
      matched[0]?.source_tier !== "verified_primary" ||
      matched[0].rule_key !== rule.rule_key
    )
      return unavailable("condition_inconsistent");
    conditionStates.push([rule.id, matched[0].outcome]);
  }
  conditionStates.sort(([a], [b]) => a.localeCompare(b));
  const scope = reportEstimationScope(product, primary, profile, scenario);
  if (!scope) return unavailable("scope_invalid");
  const parsed = aggregateScopeSchema.safeParse({
    ...scope,
    cohortVersion: aggregateCohortVersion,
    cohortKey: JSON.stringify([aggregateReportFeatures(profile), conditionStates]),
  });
  return parsed.success ? { scope: parsed.data, reason: null } : unavailable("scope_invalid");
}

export function reportAggregateScope(
  product: Product,
  rules: readonly Rule[],
  profile: readonly Profile[],
  scenario: "unknown" | "individual",
  conditions: readonly Condition[],
  now: Date,
): EstimationScope | null {
  return assessReportAggregateScope(product, rules, profile, scenario, conditions, now).scope;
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

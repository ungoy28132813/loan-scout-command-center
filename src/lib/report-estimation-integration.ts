import {
  estimateHistoricalCohort,
  type EstimationScope,
  type HistoricalObservation,
} from "./historical-cohort-estimator";
import type { Rule } from "./match-engine";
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

export function reportEstimationPresentation(scope: EstimationScope | null) {
  const result = evaluateReportEstimation(scope);
  return {
    status: result.status,
    approvalProbability: result.approvalProbability,
    estimatedCreditLimit: result.estimatedCreditLimit,
    estimatedLoanAmount: result.estimatedLoanAmount,
  };
}

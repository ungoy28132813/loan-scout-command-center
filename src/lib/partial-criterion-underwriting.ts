import type { Tables } from "@/integrations/supabase/types";
import { validHttpsUrl } from "./lender-research";
import { storedReferenceFreshness } from "./stored-credit-reference";

export const PARTIAL_CRITERION_RULE_KEYS = [
  "max_dti_pct",
  "max_collections",
  "max_chargeoffs",
] as const;

export type PartialCriterionRuleKey = (typeof PARTIAL_CRITERION_RULE_KEYS)[number];

const EXACT_BUREAUS = new Set(["transunion", "experian", "equifax"]);
const QUALITATIVE_CRITERION_ONLY =
  /\b(?:considered|ideal|typical(?:ly)?|may consider|broader credit|subject to underwriting)\b/i;
const PROSPER_PRIOR_HISTORY =
  /\b(?:prior prosper|returning borrower|prosper marketplace|prosper loan charge-?off)\b/i;

export type PartialCriterionCandidate = Pick<
  Tables<"source_review_candidates">,
  | "id"
  | "product_id"
  | "seed_key"
  | "criterion"
  | "scope"
  | "rule_key"
  | "bureau"
  | "score_model"
  | "lookback_months"
  | "threshold"
  | "input_key"
  | "text_threshold"
  | "application_mode"
  | "requires_verified_facts"
  | "representable"
  | "evidence_status"
  | "review_status"
  | "source_title"
  | "source_url"
  | "verified_on"
  | "effective_date"
  | "stale_after_days"
>;

export type ActiveRuleScope = Pick<
  Tables<"lender_rules">,
  | "product_id"
  | "rule_key"
  | "bureau"
  | "score_model"
  | "lookback_months"
  | "application_mode"
  | "input_key"
  | "approval_status"
>;

export function isPartialCriterionRuleKey(
  key: string | null | undefined,
): key is PartialCriterionRuleKey {
  return key === "max_dti_pct" || key === "max_collections" || key === "max_chargeoffs";
}

export function hasActiveRuleInScope(
  candidate: Pick<
    PartialCriterionCandidate,
    | "product_id"
    | "rule_key"
    | "bureau"
    | "score_model"
    | "lookback_months"
    | "application_mode"
    | "input_key"
  >,
  activeRules: readonly ActiveRuleScope[],
): boolean {
  if (!candidate.rule_key) return false;
  const candidateMode = candidate.application_mode || "any";
  return activeRules.some(
    (rule) =>
      rule.approval_status === "active" &&
      rule.product_id === candidate.product_id &&
      rule.rule_key === candidate.rule_key &&
      (rule.bureau ?? null) === (candidate.bureau ?? null) &&
      (rule.score_model ?? null) === (candidate.score_model ?? null) &&
      (rule.lookback_months ?? null) === (candidate.lookback_months ?? null) &&
      (rule.application_mode || "any") === candidateMode &&
      (rule.input_key ?? null) === (candidate.input_key ?? null),
  );
}

/** Prosper's prior marketplace loan charge-off rule applies only to Prosper loan history,
 * never to report-wide collections or charge-offs.
 */
export function isProsperPriorHistoryTransposition(
  candidate: Pick<PartialCriterionCandidate, "rule_key" | "seed_key" | "criterion" | "scope">,
): boolean {
  if (candidate.rule_key !== "max_chargeoffs" && candidate.rule_key !== "max_collections")
    return false;
  const combined = `${candidate.seed_key ?? ""} ${candidate.criterion} ${candidate.scope}`;
  return PROSPER_PRIOR_HISTORY.test(combined);
}

/** Independent validation for exact-product max DTI, max collections, and max charge-offs.
 * Never requires other lender underwriting fields to be documented or known.
 */
export function partialCriterionActivationBlock(
  candidate: PartialCriterionCandidate,
  activeRules: readonly ActiveRuleScope[] = [],
  now = new Date(),
): string | null {
  if (!isPartialCriterionRuleKey(candidate.rule_key)) return null;
  if (candidate.review_status !== "pending") return "Source is no longer awaiting review.";
  if (!candidate.representable) return "This source is a note, not an executable rule.";
  if (candidate.evidence_status !== "primary_source_pending_owner")
    return "Only primary evidence is eligible for activation.";
  if (!candidate.product_id || !validHttpsUrl(candidate.source_url))
    return "Exact product and credential-free HTTPS source are required.";
  if (!candidate.scope.trim() || !candidate.criterion.trim() || !candidate.source_title.trim())
    return "The criterion, scope and source title must be present.";
  if (storedReferenceFreshness(candidate, now) === "review_due")
    return "Source review is due or the rule is not yet effective.";
  if (hasActiveRuleInScope(candidate, activeRules))
    return "An active rule already exists in this exact scope; reconcile instead of duplicating.";
  if (isProsperPriorHistoryTransposition(candidate))
    return "Prosper prior marketplace loan history cannot be transposed into a general credit-report maximum.";

  const threshold = candidate.threshold == null ? null : Number(candidate.threshold);
  if (threshold == null || !Number.isFinite(threshold) || threshold < 0)
    return "An explicit published numerical threshold is required; do not infer a cutoff.";
  if (QUALITATIVE_CRITERION_ONLY.test(candidate.criterion) && !/\d/.test(candidate.criterion))
    return "Source text only mentions this factor qualitatively without a published numerical cutoff.";
  if (candidate.score_model != null || candidate.lookback_months != null)
    return "Score model and lookback window do not apply to this partial-criterion rule.";

  if (candidate.rule_key === "max_dti_pct") {
    if (threshold > 100) return "Maximum DTI percentage must be between 0 and 100.";
    if (candidate.bureau != null)
      return "Maximum DTI is goal-scoped and must not be restricted to a single credit bureau.";
    return null;
  }

  if (!Number.isSafeInteger(threshold))
    return "Maximum collections and charge-offs require a whole-number threshold.";
  if (!EXACT_BUREAUS.has(candidate.bureau ?? ""))
    return "Exact credit bureau (TransUnion, Experian, or Equifax) is required for collections and charge-offs.";
  return null;
}

export interface PendingPartialCriterionAudit {
  eligible: PartialCriterionCandidate[];
  preservedNotes: PartialCriterionCandidate[];
  blockedDuplicates: PartialCriterionCandidate[];
  otherPending: PartialCriterionCandidate[];
}

const RELEVANT_NOTE_TEXT = /\b(?:dti|debt[- ]to[- ]income|collection|charge[- ]?off|delinquen)\b/i;

/** Re-evaluates pending research records without activating rules or inferring missing thresholds. */
export function auditPendingPartialCriteria(
  candidates: readonly PartialCriterionCandidate[],
  activeRules: readonly ActiveRuleScope[],
  now = new Date(),
): PendingPartialCriterionAudit {
  const eligible: PartialCriterionCandidate[] = [];
  const preservedNotes: PartialCriterionCandidate[] = [];
  const blockedDuplicates: PartialCriterionCandidate[] = [];
  const otherPending: PartialCriterionCandidate[] = [];

  for (const candidate of candidates) {
    if (candidate.review_status !== "pending") continue;
    if (isPartialCriterionRuleKey(candidate.rule_key)) {
      if (hasActiveRuleInScope(candidate, activeRules)) {
        blockedDuplicates.push(candidate);
      } else if (partialCriterionActivationBlock(candidate, activeRules, now) === null) {
        eligible.push(candidate);
      } else {
        preservedNotes.push(candidate);
      }
      continue;
    }
    if (RELEVANT_NOTE_TEXT.test(`${candidate.criterion} ${candidate.scope}`)) {
      preservedNotes.push(candidate);
    } else {
      otherPending.push(candidate);
    }
  }

  return { eligible, preservedNotes, blockedDuplicates, otherPending };
}

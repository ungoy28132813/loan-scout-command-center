import type { Tables } from "@/integrations/supabase/types";
import { validHttpsUrl } from "./lender-research";
import { storedReferenceFreshness } from "./stored-credit-reference";
import {
  hasActiveRuleInScope,
  isPartialCriterionRuleKey,
  partialCriterionActivationBlock,
  type ActiveRuleScope,
} from "./partial-criterion-underwriting";

export type SourceCandidate = Tables<"source_review_candidates">;
export type SourceDecision = "approve_active" | "keep_note" | "reject";

/** Local identity of the displayed evidence. Never persist or log this snapshot. */
export function sourceReviewKey(candidate: SourceCandidate): string {
  return JSON.stringify(
    Object.entries(candidate).sort(([left], [right]) => left.localeCompare(right)),
  );
}

export function sourceActivationBlock(
  candidate: SourceCandidate,
  now = new Date(),
  activeRules: readonly ActiveRuleScope[] = [],
): string | null {
  if (candidate.review_status !== "pending") return "Source is no longer awaiting review.";
  if (!candidate.representable) return "This source is a note, not an executable rule.";
  if (candidate.evidence_status !== "primary_source_pending_owner")
    return "Only primary evidence is eligible for activation.";
  if (!candidate.rule_key || !candidate.product_id || !validHttpsUrl(candidate.source_url))
    return "Exact rule, product and HTTPS source are required.";
  // These three criteria can be approved independently of every other lender field.
  // A missing threshold for THIS criterion is different from missing OTHER criteria.
  if (["max_dti_pct", "max_collections", "max_chargeoffs"].includes(candidate.rule_key)) {
    const threshold = candidate.threshold;
    if (threshold == null || !Number.isFinite(threshold))
      return "This requirement needs its own explicit published numeric threshold.";
    if (candidate.rule_key === "max_dti_pct" && (threshold < 0 || threshold > 100))
      return "The documented DTI maximum must be a percentage between 0 and 100.";
    if (candidate.rule_key !== "max_dti_pct") {
      if (!Number.isSafeInteger(threshold) || threshold < 0)
        return "The documented collections or charge-off maximum must be a nonnegative count.";
      if (!["transunion", "experian", "equifax"].includes(candidate.bureau ?? ""))
        return "The credit-report bureau for this count must be established.";
    }
  }
  if (!candidate.scope.trim() || !candidate.criterion.trim() || !candidate.source_title.trim())
    return "The criterion, scope and source title must be present.";
  if (storedReferenceFreshness(candidate, now) === "review_due")
    return "Source review is due or the rule is not yet effective.";
  if (hasActiveRuleInScope(candidate, activeRules))
    return "An active rule already exists in this exact scope; reconcile instead of duplicating.";
  if (isPartialCriterionRuleKey(candidate.rule_key))
    return partialCriterionActivationBlock(candidate, activeRules, now);
  return null;
}

/** A review applies only to the exact displayed candidate, not a newer row with the same ID.
 * Server-side role and row locks remain authoritative; this client preflight cannot close the
 * transaction race between reading and executing the existing two-argument RPC.
 */
export function sourceDecisionBlock(
  reviewed: SourceCandidate,
  current: SourceCandidate | null,
  decision: SourceDecision,
  now = new Date(),
  activeRules: readonly ActiveRuleScope[] = [],
): string | null {
  if (!current || sourceReviewKey(reviewed) !== sourceReviewKey(current))
    return "Source changed or could not be loaded. Refresh and review the current evidence.";
  if (current.review_status !== "pending") return "Source is no longer awaiting review.";
  return decision === "approve_active" ? sourceActivationBlock(current, now, activeRules) : null;
}

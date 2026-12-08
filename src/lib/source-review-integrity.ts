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

/** Automatic display routing only. Never persist an approval or change matching inputs. */
export function isRoutineSourceNote(candidate: SourceCandidate, now = new Date()): boolean {
  return (
    candidate.review_status === "pending" &&
    !candidate.representable &&
    candidate.evidence_status === "secondary_source_pending_owner" &&
    Boolean(
      candidate.product_id &&
      candidate.criterion?.trim() &&
      candidate.scope?.trim() &&
      candidate.source_title?.trim(),
    ) &&
    validHttpsUrl(candidate.source_url) &&
    storedReferenceFreshness(candidate, now) === "within_review_window"
  );
}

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

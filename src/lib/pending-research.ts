import { supabase } from "@/integrations/supabase/client";
import type { Database } from "@/integrations/supabase/types";
import type { PendingResearchCandidate } from "@/lib/match-engine";

const metadata = "id, product_id, review_status, evidence_status, representable" as const;
const referenceFields =
  "id, product_id, review_status, evidence_status, representable, seed_key, criterion, scope, source_title, source_url, source_locator, version_label, stale_after_days, verified_on, effective_date, not_enforced_reason, rule_key, threshold, bureau, score_model, lookback_months" as const;

export type StoredResearchCandidate = Pick<
  Database["public"]["Tables"]["source_review_candidates"]["Row"],
  | keyof PendingResearchCandidate
  | "seed_key"
  | "version_label"
  | "stale_after_days"
  | "criterion"
  | "scope"
  | "source_title"
  | "source_url"
  | "source_locator"
  | "verified_on"
  | "effective_date"
  | "not_enforced_reason"
  | "rule_key"
  | "threshold"
  | "bureau"
  | "score_model"
  | "lookback_months"
>;

/** Staff-only public research; no applicant data or reviewer identifiers. */
export function loadPendingResearchReview(
  includeReferenceNotes: true,
  includeApprovedSources?: boolean,
): Promise<StoredResearchCandidate[]>;
export function loadPendingResearchReview(
  includeReferenceNotes?: false,
): Promise<PendingResearchCandidate[]>;
export async function loadPendingResearchReview(
  includeReferenceNotes = false,
  includeApprovedSources = false,
): Promise<PendingResearchCandidate[]> {
  const { data, error, count } = await (includeReferenceNotes
    ? supabase
        .from("source_review_candidates")
        .select(referenceFields, { count: "exact" })
        .in(
          "review_status",
          includeApprovedSources
            ? ["pending", "kept_as_note", "approved_active"]
            : ["pending", "kept_as_note"],
        )
    : supabase
        .from("source_review_candidates")
        .select(metadata, { count: "exact" })
        .eq("review_status", "pending")
        .eq("evidence_status", "primary_source_pending_owner"));
  if (error || count == null || count !== (data?.length ?? 0))
    throw new Error(
      "Pending lender research could not be completely loaded; retry before matching.",
    );
  return data ?? [];
}

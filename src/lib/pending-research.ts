import { supabase } from "@/integrations/supabase/client";
import type { PendingResearchCandidate } from "@/lib/match-engine";

/** Staff-only public research metadata; no applicant data or candidate thresholds. */
export async function loadPendingResearchReview(
  includeReferenceNotes = false,
): Promise<PendingResearchCandidate[]> {
  const query = supabase
    .from("source_review_candidates")
    .select("id, product_id, review_status, evidence_status, representable", { count: "exact" });
  const { data, error, count } = await (includeReferenceNotes
    ? query.in("review_status", ["pending", "kept_as_note"])
    : query.eq("review_status", "pending").eq("evidence_status", "primary_source_pending_owner"));
  if (error || count === null || count !== (data?.length ?? 0))
    throw new Error(
      "Pending lender research could not be completely loaded; retry before matching.",
    );
  return data ?? [];
}

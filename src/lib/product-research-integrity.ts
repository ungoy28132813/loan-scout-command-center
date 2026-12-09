import type { Tables } from "@/integrations/supabase/types";
import { researchIsStale, validHttpsUrl } from "./lender-research";

export function isRoutineProductNote(item: Tables<"product_research_sources">): boolean {
  return (
    item.review_status === "pending" &&
    item.source_tier === "secondary_source" &&
    Boolean(item.product_id && item.source_title?.trim() && item.channel_scope?.trim()) &&
    validHttpsUrl(item.source_url) &&
    !researchIsStale(item.source_checked_on) &&
    item.proposed_changes != null &&
    typeof item.proposed_changes === "object" &&
    !Array.isArray(item.proposed_changes) &&
    Object.keys(item.proposed_changes).length === 0
  );
}

import { isRuleStale } from "./lender-intelligence";

type EvidenceDate = {
  verified_on: string;
  stale_after_days: number;
  effective_date: string | null;
};
type Rule = EvidenceDate & { id: string; approval_status: string };
type Note = EvidenceDate & { id: string; review_status: string; evidence_status: string };

function current(item: EvidenceDate, today: Date): boolean {
  if (isRuleStale(item.verified_on, item.stale_after_days, today)) return false;
  if (item.effective_date === null) return true;
  const effective = new Date(item.effective_date + "T00:00:00Z");
  return (
    Number.isFinite(effective.getTime()) &&
    effective.toISOString().slice(0, 10) === item.effective_date &&
    effective <= today
  );
}

/** Counts current evidence records, not distinct policies or approval gates. */
export function researchCoverage(rules: Rule[], notes: Note[], now = new Date()) {
  const today = new Date(now.toISOString().slice(0, 10) + "T00:00:00Z");
  const enforced = new Set(
    rules.filter((r) => r.approval_status === "active" && current(r, today)).map((r) => r.id),
  ).size;
  const retained = notes.filter((n) => n.review_status === "kept_as_note" && current(n, today));
  const primary = new Set(
    retained.filter((n) => n.evidence_status === "primary_source_pending_owner").map((n) => n.id),
  ).size;
  const secondary = new Set(
    retained.filter((n) => n.evidence_status === "secondary_source_pending_owner").map((n) => n.id),
  ).size;
  return { enforced, primary, secondary, total: enforced + primary + secondary };
}

/** Research-priority policy for the December 8, 2026 evidence cohort.
 * Weights organize research, never approval odds, eligibility or estimated amounts.
 */
type Evidence = {
  id: string;
  seed_key: string;
  evidence_status: string;
  review_status: string;
  representable: boolean;
  effective_date: string | null;
  version_label: string | null;
  criterion: string;
};

export const EVIDENCE_QUALITY = {
  official_requirement: 100,
  authenticated_outcome: 90,
  documented_community: 65,
  first_person: 45,
  secondhand: 25,
  unverified: 0,
} as const;

export type EvidenceKind = keyof typeof EVIDENCE_QUALITY;

// These records were individually reviewed for provenance in the two dated research batches.
const firstPerson = new Set([
  "dp-20260520-amex-bbc-6865426",
  "dp-20260217-chase-cfu-1r7hz2d",
  "dp-20261205-cfu-1ydaygz",
  "dp-20261201-cfu-1y9lhki",
  "dp-20260829-graphite-1w1xvjv",
  "dp-20260820-cfu-1udwmq3",
  "dp-20260222-cfu-1rc06sd",
  "dp-20251013-cfu-6843944",
  "dp-20250826-cfu-6839164",
]);
const secondhand = new Set([
  "dp-20260205-amex-bbc-6855450",
  "dp-20261128-bbc-6878737",
]);

export function publicationRecency(date: string | null): number {
  if (!date || !/^\d{4}-\d{2}-\d{2}$/.test(date)) return 0;
  const parsed = Date.parse(date);
  if (!Number.isFinite(parsed) || new Date(parsed).toISOString().slice(0, 10) !== date) return 0;
  if (date < "2025-03-01" || date > "2026-12-08") return 0;
  if (date >= "2026-08-01") return 1;
  if (date >= "2026-01-01") return 0.75;
  return 0.5;
}

export function evidencePriority(source: Evidence) {
  let kind: EvidenceKind = "unverified";
  const community =
    source.evidence_status === "secondary_source_pending_owner" &&
    !source.representable &&
    source.seed_key.startsWith("dp-");
  if (source.review_status !== "rejected") {
    if (
      source.evidence_status === "primary_source_pending_owner" &&
      source.review_status === "approved_active" &&
      source.representable
    ) {
      kind = "official_requirement";
    } else if (community) {
      if (secondhand.has(source.seed_key)) kind = "secondhand";
      else if (
        firstPerson.has(source.seed_key) ||
        source.version_label === "community_first_person_v1"
      ) {
        kind = "first_person";
      }
    }
  }
  const recency = publicationRecency(source.effective_date);
  const quality = EVIDENCE_QUALITY[kind];
  // Existing official rules retain their authority separately from this display weight.
  return { kind, quality, recency, priority: quality * recency, community };
}

export function orderEvidence<T extends Evidence>(sources: readonly T[]): T[] {
  return [...sources].sort(
    (a, b) =>
      evidencePriority(b).priority - evidencePriority(a).priority ||
      (b.effective_date ?? "").localeCompare(a.effective_date ?? "") ||
      a.id.localeCompare(b.id),
  );
}

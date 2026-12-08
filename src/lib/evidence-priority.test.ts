import { describe, expect, it } from "vitest";
import { evidencePriority, orderEvidence, publicationRecency } from "./evidence-priority";

const observation = {
  id: "synthetic-observation",
  seed_key: "dp-synthetic",
  criterion: "Reported approval",
  evidence_status: "secondary_source_pending_owner",
  review_status: "pending",
  representable: false,
  effective_date: "2026-12-01",
  version_label: "community_first_person_v1",
};

describe("research evidence priority", () => {
  it("uses only valid publication dates in the approved research cohort", () => {
    expect(publicationRecency("2025-03-01")).toBe(0.5);
    expect(publicationRecency("2026-01-01")).toBe(0.75);
    expect(publicationRecency("2026-08-01")).toBe(1);
    expect(publicationRecency("2026-12-08")).toBe(1);
    for (const date of [null, "2025-02-28", "2026-12-09", "2026-02-30", "2026-8-1"]) {
      expect(publicationRecency(date)).toBe(0);
    }
  });

  it("weights first-person and secondhand reports without authenticating them", () => {
    expect(evidencePriority(observation)).toMatchObject({
      kind: "first_person",
      quality: 45,
      priority: 45,
      community: true,
    });
    expect(
      evidencePriority({
        ...observation,
        seed_key: ["dp", "20260205", "amex", "bbc", "6855450"].join("-"),
        effective_date: "2026-02-05",
        version_label: null,
      }),
    ).toMatchObject({ kind: "secondhand", quality: 25, priority: 18.75 });
  });

  it("withholds priority for rejected, unclassified or undated reports", () => {
    expect(evidencePriority({ ...observation, review_status: "rejected" }).priority).toBe(0);
    expect(evidencePriority({ ...observation, version_label: null }).priority).toBe(0);
    expect(evidencePriority({ ...observation, effective_date: null }).priority).toBe(0);
    expect(evidencePriority({ ...observation, representable: true }).community).toBe(false);
  });

  it("does not classify pending official documents as approved requirements", () => {
    const primary = {
      ...observation,
      seed_key: "synthetic-official",
      evidence_status: "primary_source_pending_owner",
      representable: true,
    };
    expect(evidencePriority(primary).quality).toBe(0);
    expect(evidencePriority({ ...primary, review_status: "approved_active" }).quality).toBe(100);
  });

  it("sorts by quality and recency without mutating the source array", () => {
    const older = { ...observation, id: "old", effective_date: "2025-04-01" };
    const sources = [older, observation];
    expect(orderEvidence(sources).map((source) => source.id)).toEqual([observation.id, older.id]);
    expect(sources[0]).toBe(older);
  });
});

import { describe, expect, it } from "vitest";
import { researchCoverage } from "./research-coverage";

describe("combined underwriting evidence coverage", () => {
  it("counts current retained notes without duplicating approved sources or counting pending notes", () => {
    const date = {
      verified_on: "2026-11-29",
      stale_after_days: 180,
      effective_date: null,
    };
    const rule = { ...date, id: "r1", approval_status: "active" };
    const note = {
      ...date,
      id: "n1",
      review_status: "kept_as_note",
      evidence_status: "primary_source_pending_owner",
    };
    expect(
      researchCoverage(
        [rule, rule, { ...rule, id: "r2", approval_status: "proposed" }],
        [
          note,
          note,
          { ...note, id: "n2", evidence_status: "secondary_source_pending_owner" },
          { ...note, id: "n3", review_status: "approved_active" },
          { ...note, id: "n4", review_status: "pending" },
          { ...note, id: "n5", review_status: "rejected" },
          { ...note, id: "n6", verified_on: "2025-01-01" },
          { ...note, id: "n7", effective_date: "2027-01-01" },
        ],
        new Date("2026-12-08T23:59:00Z"),
      ),
    ).toEqual({ enforced: 1, primary: 1, secondary: 1, total: 3 });
  });
});

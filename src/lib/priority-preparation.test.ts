import { describe, expect, it } from "vitest";
import { PREPARATION_NOTES, preparationNote, truistIllustrativeCap } from "./priority-preparation";

describe("source-scoped preparation priorities", () => {
  it("matches all twenty-five exact retained source notes without turning them into rules", () => {
    expect(PREPARATION_NOTES).toHaveLength(25);
    expect(new Set(PREPARATION_NOTES.map((n) => n.seed)).size).toBe(25);
    for (const note of PREPARATION_NOTES) {
      const candidate = {
        seed_key: note.seed,
        product_id: note.product,
        source_url: note.source,
        evidence_status: "primary_source_pending_owner",
        review_status: "kept_as_note",
        representable: false,
      };
      expect(preparationNote(candidate)).toEqual(note);
      expect(preparationNote({ ...candidate, review_status: "pending" })).toEqual(note);
      expect(preparationNote({ ...candidate, product_id: "other" })).toBeUndefined();
      expect(preparationNote({ ...candidate, source_url: "https://example.com" })).toBeUndefined();
      expect(preparationNote({ ...candidate, representable: true })).toBeUndefined();
      expect(preparationNote({ ...candidate, review_status: "rejected" })).toBeUndefined();
      expect(preparationNote({ ...candidate, review_status: "approved_active" })).toBeUndefined();
      expect(
        preparationNote({ ...candidate, evidence_status: "secondary_source_pending_owner" }),
      ).toBeUndefined();
    }
  });
  it("calculates the conditional revenue illustration, with the 24-month boundary", () => {
    expect(truistIllustrativeCap(30000, 23, false)).toBe(25000);
    expect(truistIllustrativeCap(30000, 24, false)).toBe(60000);
    expect(truistIllustrativeCap(30000, 24, true)).toBe(30000);
    expect(truistIllustrativeCap(12000, 0, true)).toBe(12000);
    expect(truistIllustrativeCap(0, 24, false)).toBe(0);
    expect(truistIllustrativeCap(-1, 24, false)).toBeNull();
    expect(truistIllustrativeCap(1000, 1.5, false)).toBeNull();
    expect(truistIllustrativeCap(Infinity, 24, false)).toBeNull();
  });
});

import { describe, expect, it } from "vitest";
import {
  PREPARATION_NOTES,
  preparationNote,
  preparationVersionMismatch,
  truistIllustrativeCap,
} from "./priority-preparation";

describe("source-scoped preparation priorities", () => {
  it("matches all ninety-nine exact retained source notes without turning them into rules", () => {
    expect(PREPARATION_NOTES).toHaveLength(99);
    expect(new Set(PREPARATION_NOTES.map((n) => n.seed)).size).toBe(99);
    expect(new Set(PREPARATION_NOTES.map((n) => n.product)).size).toBe(63);
    for (const note of PREPARATION_NOTES) {
      const candidate = {
        seed_key: note.seed,
        product_id: note.product,
        source_url: note.source,
        version_label: note.version,
        criterion: note.exactCriterion ?? "",
        evidence_status: "primary_source_pending_owner",
        review_status: "kept_as_note",
        representable: false,
      };
      expect(preparationNote(candidate)).toEqual(note);
      expect(preparationVersionMismatch(candidate)).toBe(false);
      expect(preparationVersionMismatch({ ...candidate, version_label: null })).toBe(
        note.version !== null,
      );
      expect(preparationVersionMismatch({ ...candidate, version_label: "new version" })).toBe(true);
      expect(preparationVersionMismatch({ ...candidate, product_id: "other" })).toBe(false);
      expect(preparationVersionMismatch({ ...candidate, representable: true })).toBe(false);
      expect(preparationNote({ ...candidate, review_status: "pending" })).toEqual(note);
      expect(preparationNote({ ...candidate, product_id: "other" })).toBeUndefined();
      expect(preparationNote({ ...candidate, source_url: "https://example.com" })).toBeUndefined();
      if (note.version !== null) {
        expect(preparationNote({ ...candidate, version_label: null })).toBeUndefined();
      } else {
        expect(preparationNote({ ...candidate, criterion: "Changed criterion" })).toBeUndefined();
        expect(preparationVersionMismatch({ ...candidate, criterion: "Changed criterion" })).toBe(
          true,
        );
      }
      expect(preparationNote({ ...candidate, version_label: "changed version" })).toBeUndefined();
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

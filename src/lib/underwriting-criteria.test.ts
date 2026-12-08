import { describe, expect, it } from "vitest";
import { underwritingCriteria } from "./underwriting-criteria";

const rule = (id: string, approval_status: string, product_id = "p1") => ({
  id,
  approval_status,
  product_id,
});
const source = (
  id: string,
  review_status: string,
  resulting_rule_id: string | null = null,
  product_id = "p1",
) => ({ id, review_status, resulting_rule_id, product_id });

describe("unified underwriting criteria", () => {
  it("counts active rules and reviewed notes once, preserving linked evidence", () => {
    const result = underwritingCriteria(
      "p1",
      [rule("r1", "active"), rule("r2", "retired"), rule("r3", "active", "p2")],
      [
        source("s1", "approved_active", "r1"),
        source("s2", "kept_as_note"),
        source("s3", "approved_active", "r2"),
        source("s4", "pending"),
        source("s5", "rejected"),
        source("s6", "kept_as_note", null, "p2"),
      ],
    );
    expect(result.total).toBe(2);
    expect(result.active.map((r) => r.id)).toEqual(["r1"]);
    expect(result.notes.map((s) => s.id)).toEqual(["s2"]);
    expect(result.linked("r1").map((s) => s.id)).toEqual(["s1"]);
    expect(result.linked("r2").map((s) => s.id)).toEqual(["s3"]);
    expect(result.otherRules.map((r) => r.id)).toEqual(["r2"]);
    expect(result.otherSources.map((s) => s.id)).toEqual(["s4", "s5"]);
  });

  it("does not count missing or retired rules as active", () => {
    const result = underwritingCriteria(
      "p1",
      [rule("r1", "retired"), rule("r2", "rejected")],
      [
        source("s1", "approved_active", "missing"),
        source("s2", "approved_active", "r2"),
        source("s3", "kept_as_note"),
      ],
    );
    expect(result.total).toBe(1);
    expect(result.active).toEqual([]);
    expect(result.otherSources.map((s) => s.id)).toEqual(["s1", "s2"]);
  });

  it("handles products without reviewed criteria", () => {
    const result = underwritingCriteria("p1", [], [source("s1", "pending")]);
    expect(result.total).toBe(0);
    expect(result.otherSources).toHaveLength(1);
  });
});

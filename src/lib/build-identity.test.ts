import { describe, expect, it } from "vitest";
import { BUILD_COMMIT, normalizeBuildCommit, RELEASE_MARKER, SOURCE_TREE } from "./build-identity";

describe("public build identity", () => {
  it("allows only an exact Git commit or the unknown marker", () => {
    const revision = "a".repeat(40);
    expect(normalizeBuildCommit("  " + revision.toUpperCase() + "\n")).toBe(revision);
    for (const invalid of [null, undefined, {}, "abcdef", "z".repeat(40), "unexpected input"]) {
      expect(normalizeBuildCommit(invalid)).toBe("unknown");
    }
    expect(BUILD_COMMIT).toMatch(/^(?:[a-f0-9]{40}|unknown)$/);
  });

  it("keeps the checkpoint identifier separate from an exact commit", () => {
    expect(RELEASE_MARKER).toBe("2026-12-08-reconciliation-planning-143");
    expect(RELEASE_MARKER).not.toBe(BUILD_COMMIT);
    expect(SOURCE_TREE).toMatch(/^(?:[a-f0-9]{40}|unknown)$/);
  });
});

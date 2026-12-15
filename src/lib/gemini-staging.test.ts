import { execFileSync } from "node:child_process";
import { describe, expect, it } from "vitest";

describe("Gemini proposed research import (offline only)", () => {
  it("reconciles the full catalog and passes the supplied predicate fixtures", () => {
    // No runtime imports, credentials or live funding decisions. Ubuntu CI has Python 3.
    const output = execFileSync("python3", ["scripts/gemini-staging/test_staging.py"], {
      encoding: "utf8",
      env: { ...process.env, PYTHONDONTWRITEBYTECODE: "1" },
    });
    expect(typeof output).toBe("string");
  });
});

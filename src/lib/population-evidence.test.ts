import { describe, expect, it } from "vitest";
import { attestedOwnedValue } from "./population-evidence";

const evidence = {
  report_id: "report",
  report_date: "2026-06-15",
  bureau: "transunion",
  eligible: true,
  confirmed: true,
  fingerprint: "a".repeat(64),
  owned_utilization_pct: 50,
};
describe("attested bureau value", () => {
  it("accepts exact current confirmed bureau evidence", () => {
    expect(attestedOwnedValue(evidence, "report", "transunion", "2026-06-15")).toBe(50);
  });
  it("rejects stale or cross-report evidence", () => {
    expect(attestedOwnedValue(evidence, "other", "transunion", "2026-06-15")).toBeNull();
    expect(attestedOwnedValue(evidence, "report", "experian", "2026-06-15")).toBeNull();
    expect(attestedOwnedValue(evidence, "report", "transunion", "2026-06-16")).toBeNull();
    expect(
      attestedOwnedValue({ ...evidence, confirmed: false }, "report", "transunion", "2026-06-15"),
    ).toBeNull();
  });
  it("rejects invalid values and incomplete population", () => {
    for (const value of [null, -1, Infinity, NaN, "50"]) {
      expect(
        attestedOwnedValue(
          { ...evidence, owned_utilization_pct: value },
          "report",
          "transunion",
          "2026-06-15",
        ),
      ).toBeNull();
    }
    expect(
      attestedOwnedValue({ ...evidence, eligible: false }, "report", "transunion", "2026-06-15"),
    ).toBeNull();
  });
});

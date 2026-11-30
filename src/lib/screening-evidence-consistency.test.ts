import { describe, expect, it } from "vitest";
import {
  assertStableScreeningEvidence,
  type ScreeningEvidence,
} from "./screening-evidence-consistency";

const baseline: ScreeningEvidence = {
  reports: [{ id: "synthetic-report", extraction_status: "verified" }],
  fields: [
    { bureau: "transunion", value: 700 },
    { bureau: "experian", value: 680 },
  ],
  products: [{ id: "synthetic-product", published_max_amount: 10000 }],
  rules: [{ id: "synthetic-rule", threshold: 650 }],
  research: [{ id: "synthetic-candidate", representable: false }],
  populations: { transunion: { fingerprint: "synthetic", confirmed: true } },
};

describe("recommendation evidence consistency", () => {
  it("ignores database row order and JSON key order", () => {
    expect(() =>
      assertStableScreeningEvidence(baseline, {
        ...baseline,
        fields: [
          { value: 680, bureau: "experian" },
          { value: 700, bureau: "transunion" },
        ],
      }),
    ).not.toThrow();
  });

  it.each([
    { reports: [{ id: "newer-report", extraction_status: "verified" }] },
    { fields: [{ bureau: "transunion", value: 710 }] },
    { products: [{ id: "synthetic-product", published_max_amount: 20000 }] },
    { rules: [{ id: "synthetic-rule", threshold: 720 }] },
    { rules: [] },
    { research: [] },
    { populations: { transunion: { fingerprint: "changed", confirmed: true } } },
    { populations: { transunion: { fingerprint: "synthetic", confirmed: false } } },
  ])("rejects changed evidence: %j", (patch) => {
    expect(() => assertStableScreeningEvidence(baseline, { ...baseline, ...patch })).toThrow(
      "evidence changed",
    );
  });

  it("detects a duplicate rather than treating row sets as unique", () => {
    expect(() =>
      assertStableScreeningEvidence(baseline, {
        ...baseline,
        fields: [...baseline.fields, baseline.fields[0]],
      }),
    ).toThrow("evidence changed");
  });
});

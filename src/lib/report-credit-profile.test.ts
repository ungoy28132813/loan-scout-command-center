import { describe, expect, it } from "vitest";
import { reportCreditProfile } from "./report-credit-profile";
import type { Facts } from "./match-engine";

describe("report credit profile", () => {
  it("keeps bureaus and models separate and preserves verified zero readings", () => {
    const facts: Facts = {
      scores: [
        { bureau: "transunion", model: "FICO 8", value: 700 },
        { bureau: "experian", model: "VantageScore 3.0", value: 680 },
      ],
      bureau: {
        transunion: { collections_count: 0, utilization_pct: 24.5, inquiries_6mo: 2 },
        experian: { collections_count: 1 },
      },
      attestedOwnedUtilization: { transunion: 22 },
      answers: {},
      criticalWarnings: [],
    };
    const profiles = reportCreditProfile(facts);
    expect(profiles[0]?.scores).toEqual([{ model: "FICO 8", value: 700 }]);
    expect(profiles[1]?.scores).toEqual([{ model: "VantageScore 3.0", value: 680 }]);
    expect(profiles[2]?.scores).toEqual([]);
    expect(profiles[0]?.summaries.find((field) => field.key === "collections_count")?.value).toBe(
      0,
    );
    expect(profiles[1]?.summaries.find((field) => field.key === "inquiries_6mo")?.value).toBeNull();
    expect(profiles[0]?.verifiedSummaryCount).toBe(3);
    expect(profiles[0]?.attestedOwnedUtilization).toBe(22);
    expect(profiles[1]?.attestedOwnedUtilization).toBeNull();
  });

  it("rejects malformed values without inventing missing fields", () => {
    const profiles = reportCreditProfile({
      scores: [{ bureau: "transunion", model: "FICO 8", value: NaN }],
      bureau: {
        transunion: { collections_count: -1, inquiries_6mo: 1.2, bankruptcy_on_file: 2 },
      },
      attestedOwnedUtilization: { transunion: Infinity },
      answers: {},
      criticalWarnings: [],
    });
    expect(profiles[0]?.scores[0]?.value).toBeNull();
    expect(profiles[0]?.verifiedSummaryCount).toBe(0);
    expect(profiles[0]?.attestedOwnedUtilization).toBeNull();
  });
});

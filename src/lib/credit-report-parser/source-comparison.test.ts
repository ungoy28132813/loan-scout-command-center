import { describe, expect, it } from "vitest";
import { compareReportReadings } from "./source-comparison";
import type { ParseResult } from "./types";

function reading(): ParseResult {
  return {
    parserVersion: "synthetic",
    provider: "smartcredit",
    reportType: "tri_merge",
    pageCount: 2,
    reportDate: "2025-01-01",
    hasTextLayer: true,
    ocrUsed: false,
    bureausDetected: ["transunion", "experian", "equifax"],
    status: "partial",
    warnings: [],
    scores: [
      {
        bureau: "transunion",
        value: 701,
        model: null,
        scoreDate: "2025-01-01",
        page: 1,
        confidence: "low",
        needsReview: true,
        evidence: "synthetic",
      },
    ],
    fields: [],
    tradelines: [
      {
        bureau: "transunion",
        creditor: "SYNTHETIC BANK",
        last4: null,
        accountType: "Credit Card",
        balance: 0,
        creditLimit: 1000,
        isOpen: true,
        lateCount: 0,
        isCollection: false,
        isChargeoff: false,
        reconcileKey: "blk:0",
        page: 2,
        needsReview: true,
      },
    ],
  };
}

describe("counts-only source comparison", () => {
  it("separates shared Unknown from actual agreement and never verifies sources", () => {
    const a = reading();
    const b = reading();
    expect(compareReportReadings(a, b)).toEqual({
      matched: 14,
      conflicts: 0,
      unknown: 2,
      missingOrDuplicate: 0,
    });
    expect(a.status).toBe("partial");
    expect(b.scores[0]?.needsReview).toBe(true);
  });

  it("flags different values and does not conflate zero with Unknown", () => {
    const a = reading();
    const b = reading();
    b.tradelines[0]!.balance = null;
    b.tradelines[0]!.creditLimit = 2000;
    b.reportDate = "2025-02-01";
    const counts = compareReportReadings(a, b);
    expect(counts.conflicts).toBe(3);
    expect(JSON.stringify(counts)).not.toContain("SYNTHETIC BANK");
  });

  it("does not choose among duplicate groups or treat a missing bureau as an account match", () => {
    const a = reading();
    const b = reading();
    b.scores.push({ ...b.scores[0]! });
    b.tradelines[0]!.bureau = "equifax";
    expect(compareReportReadings(a, b).missingOrDuplicate).toBe(3);
  });
});

import { describe, expect, it } from "vitest";
import { provisionalReportFacts, quickReportRecommendations } from "./quick-report-recommendations";
import type { ParseResult } from "./credit-report-parser/types";

const now = new Date("2026-12-08T12:00:00Z");
const report: ParseResult = {
  parserVersion: "synthetic",
  provider: "smartcredit",
  bureausDetected: ["transunion", "experian", "equifax"],
  reportType: "tri_merge",
  reportDate: "2026-11-01",
  pageCount: 2,
  hasTextLayer: true,
  ocrUsed: false,
  scores: [
    {
      bureau: "transunion",
      model: "FICO 8",
      value: 742,
      scoreDate: "2026-11-01",
      page: 1,
      confidence: "high",
      needsReview: false,
      evidence: "Synthetic score",
    },
  ],
  fields: [
    {
      bureau: "transunion",
      key: "collections_count",
      value: 1,
      page: 2,
      confidence: "high",
      needsReview: false,
      evidence: "Synthetic count",
    },
  ],
  tradelines: [],
  warnings: [],
  status: "partial",
};

describe("one-upload report recommendations", () => {
  it("uses only local provisional facts, without questionnaire inputs", () => {
    const facts = provisionalReportFacts(report, now);
    expect(facts.scores).toEqual([{ bureau: "transunion", model: "FICO 8", value: 742 }]);
    expect(facts.bureau.transunion?.collections_count).toBe(1);
    expect(facts.answers).toEqual({});
    expect(facts.applicationMode).toBe("unknown");
  });

  it("does not substitute a score model or choose conflicting readings", () => {
    const score = report.scores[0]!;
    expect(
      provisionalReportFacts({ ...report, scores: [{ ...score, model: null }] }, now).scores,
    ).toEqual([]);
    expect(
      provisionalReportFacts(
        { ...report, scores: [score, { ...score, value: 730 }] },
        now,
      ).scores,
    ).toEqual([]);
  });

  it("retains catalog products as conditional and does not invent funding estimates", () => {
    const product = {
      id: "synthetic",
      name: "Synthetic personal loan",
      product_type: "personal_loan",
      research_status: "verified",
      lenders: { name: "Synthetic lender" },
      amount_kind: "loan_cash",
      published_min_amount: 2000,
      published_max_amount: 10000,
      official_url: "https://example.com/product",
      source_verified_on: "2026-11-01",
    };
    const result = quickReportRecommendations(report, [product], [], [], now);
    expect(result.rows).toHaveLength(1);
    expect(result.rows[0]?.tier).toBe(2);
    expect(result.rows[0]?.funding.catalogBounds?.max).toBe(10000);
    expect(result.rows[0]?.funding.estimatedCreditLimit).toBeNull();
    expect(result.rows[0]?.funding.suggestedLoanRequest).toBeNull();
  });
});

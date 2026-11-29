import { describe, expect, it } from "vitest";
import { reportFundingEvidence } from "./report-funding-evidence";

const now = new Date("2026-11-29T12:00:00Z");
const loan = {
  product_type: "personal_loan",
  amount_kind: "loan_cash",
  published_min_amount: 2000,
  published_max_amount: 40000,
  official_url: "https://example.com/loan",
  source_verified_on: "2026-11-01",
};

describe("report-only funding evidence", () => {
  it("separates catalog bounds from personalized funding and odds", () => {
    expect(reportFundingEvidence(loan, now)).toEqual({
      kind: "loan_cash",
      catalogBounds: {
        min: 2000,
        max: 40000,
        source: loan.official_url,
        catalogVerifiedOn: "2026-11-01",
      },
      approvalProbability: null,
      estimatedCreditLimit: null,
      suggestedLoanRequest: null,
    });
  });
  it.each([
    { published_min_amount: null },
    { published_max_amount: null },
    { published_max_amount: 1000 },
    { published_max_amount: Infinity },
    { amount_kind: "credit_limit" },
    { official_url: null },
    { source_verified_on: "2026-02-30" },
    { source_verified_on: "2026-08-01" },
    { source_verified_on: "2026-12-01" },
  ])("rejects incomplete, inconsistent or stale bounds: %j", (patch) => {
    expect(reportFundingEvidence({ ...loan, ...patch }, now).catalogBounds).toBeNull();
  });
  it("does not treat a card or credit line as cash or a loan request", () => {
    const card = reportFundingEvidence(
      { ...loan, product_type: "credit_card", amount_kind: "credit_limit" },
      now,
    );
    expect(card.kind).toBe("credit_limit");
    expect(card.suggestedLoanRequest).toBeNull();
    expect(card.estimatedCreditLimit).toBeNull();
  });
});

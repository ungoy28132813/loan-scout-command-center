import { describe, expect, it } from "vitest";
import { reportFundingEvidence, storedFundingReference } from "./report-funding-evidence";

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

describe("stored funding references", () => {
  it("retains a one-sided recorded range without pretending it is an offer", () => {
    const product = { ...loan, published_min_amount: null };
    expect(storedFundingReference(product, now)).toMatchObject({
      min: null,
      max: 40000,
      currentCompleteRange: false,
    });
    expect(reportFundingEvidence(product, now).suggestedLoanRequest).toBeNull();
  });

  it("preserves an older catalog range only as reference", () => {
    expect(
      storedFundingReference({ ...loan, source_verified_on: "2026-08-01" }, now),
    ).toMatchObject({
      min: 2000,
      max: 40000,
      currentCompleteRange: false,
    });
  });

  it.each([
    { published_min_amount: -1 },
    { published_max_amount: Infinity },
    { published_max_amount: 1000 },
    { published_min_amount: null, published_max_amount: null },
    { amount_kind: "credit_limit" },
  ])("rejects an invalid or incompatible stored amount: %j", (patch) => {
    expect(storedFundingReference({ ...loan, ...patch }, now)).toBeNull();
  });

  it("does not treat an invalid or future source date as a recorded check", () => {
    expect(
      storedFundingReference({ ...loan, source_verified_on: "2026-12-01" }, now)?.checked,
    ).toBeNull();
  });
});

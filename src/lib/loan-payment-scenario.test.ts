import { describe, expect, it } from "vitest";
import { loanBudgetComparison, principalForPayment } from "./loan-payment-scenario";
import type { QuickProduct } from "./quick-report-recommendations";

describe("conditional loan principal math", () => {
  it("uses a fixed payment budget with explicit rate and term", () => {
    expect(principalForPayment(500, 0, 24)).toBe(12000);
    expect(principalForPayment(500, 12, 24)).toBe(10621);
    expect(principalForPayment(500, 12, 60)).toBeGreaterThan(10621);
  });
  it("rejects invalid terms, rates and payment inputs", () => {
    expect(principalForPayment(0, 12, 24)).toBeNull();
    expect(principalForPayment(500, -1, 24)).toBeNull();
    expect(principalForPayment(500, 12, 2.5)).toBeNull();
    expect(principalForPayment(Infinity, 12, 24)).toBeNull();
  });
});

it("compares personal and business term-loan bounds without predicting funding", () => {
  const product: QuickProduct = {
    id: "synthetic",
    name: "Synthetic loan",
    product_type: "business_loan",
    research_status: null,
    lenders: null,
    amount_kind: "loan_cash",
    published_min_amount: 5000,
    published_max_amount: 25000,
    official_url: "https://example.com/loan",
    source_verified_on: "2026-12-01",
  };
  const now = new Date("2026-12-08T12:00:00Z");
  expect(loanBudgetComparison(product, 12000, now)?.scenarioMaximum).toBe(12000);
  expect(loanBudgetComparison(product, 40000, now)?.scenarioMaximum).toBe(25000);
  expect(loanBudgetComparison(product, 4000, now)?.scenarioMaximum).toBeNull();
  expect(loanBudgetComparison({ ...product, product_type: "personal_loan" }, 12000, now)).toEqual(
    loanBudgetComparison(product, 12000, now),
  );
  expect(
    loanBudgetComparison({ ...product, id: "daf0645a-23c0-40eb-98dd-27ca3be363ae" }, 12000, now),
  ).toBeNull();
});

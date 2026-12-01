import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  amortizingPayment,
  calculateTierScenario,
  currentPlannerPull,
  documentedPaymentRange,
  marketingComparison,
  plannerItemReviewKey,
  plannerProductReviewKey,
  reviewedTermOptions,
  sequencingNote,
  type PlannerItemInput,
  type PlannerProduct,
} from "./funding-planner";
import type { MatchEvaluation } from "./match-engine";
import { DATED_TERM_LEADS } from "./dated-term-research";
import { SOFI_BUSINESS_ID } from "./sofi-requirements";

const now = new Date("2026-12-01T12:00:00Z");
beforeEach(() => {
  vi.useFakeTimers({ toFake: ["Date"] });
  vi.setSystemTime(now);
});
afterEach(() => vi.useRealTimers());

const product = (patch: Partial<PlannerProduct> = {}): PlannerProduct => ({
  id: "loan",
  name: "Synthetic Loan",
  lender: "Demo Bank",
  product_type: "personal_loan",
  amount_kind: "loan_cash",
  published_min_amount: 1000,
  published_max_amount: 50000,
  source_verified_on: "2026-11-01",
  published_apr_min: 8,
  published_apr_max: 20,
  apr_source_url: "https://example.com/loan",
  apr_as_of: "2026-11-01",
  published_term_min_months: 12,
  published_term_max_months: 60,
  term_source_url: "https://example.com/loan",
  term_as_of: "2026-11-01",
  pull_type: "unknown",
  pull_risk_source_url: "https://example.com/loan",
  pull_risk_verified_on: "2026-11-01",
  official_url: "https://example.com/loan",
  ...patch,
});
const item = (patch: Partial<PlannerItemInput> = {}): PlannerItemInput => ({
  product: product(),
  amounts: { conservative: 5000, medium: 10000, expanded: 20000 },
  termMonths: 12,
  ...patch,
});
const personal = {
  goalType: "personal" as const,
  monthlyGrossIncome: 5000,
  existingMonthlyDebtPayments: 500,
  monthlyNetCashFlow: null,
  provenance: "goal-specific self-reported",
};
const emptyEvaluation: MatchEvaluation = {
  status: "needs_review",
  score: null,
  conditions: [],
  improvement_steps: [],
  summary: "Unknown",
  pricing_assumption: "No pricing inferred",
};

describe("documented payment math", () => {
  it("calculates amortizing and zero-APR payments", () => {
    expect(amortizingPayment(10000, 10, 12)).toBe(879.16);
    expect(amortizingPayment(10000, 0, 12)).toBe(833.33);
  });
  it("uses marketed APR endpoints and a selected term within the documented range", () => {
    const result = documentedPaymentRange(product(), 10000, 12);
    expect(result.low).toBe(869.88);
    expect(result.high).toBe(926.35);
    expect(result.sourceUrl).toBe("https://example.com/loan");
  });
  it("keeps payment unknown when APR, term or amount is missing", () => {
    expect(
      documentedPaymentRange(
        product({ published_apr_min: null, published_apr_max: null }),
        10000,
        12,
      ).low,
    ).toBeNull();
    expect(documentedPaymentRange(product({ apr_source_url: null }), 10000, 12).low).toBeNull();
    expect(documentedPaymentRange(product({ term_source_url: null }), 10000, 12).low).toBeNull();
    expect(
      documentedPaymentRange(
        product({ published_term_min_months: null, published_term_max_months: null }),
        10000,
        null,
      ).low,
    ).toBeNull();
    expect(documentedPaymentRange(product(), null, 12).low).toBeNull();
    expect(documentedPaymentRange(product(), 10000, 120).low).toBeNull();
  });
  it("does not infer amortizing payments for cards or credit lines", () => {
    expect(
      documentedPaymentRange(
        product({ amount_kind: "credit_limit", product_type: "credit_card" }),
        10000,
        12,
      ).low,
    ).toBeNull();
  });
  it("compares requests with marketing ranges without treating them as offers", () => {
    expect(marketingComparison(500, product())).toBe("below");
    expect(marketingComparison(5000, product())).toBe("within");
    expect(marketingComparison(60000, product())).toBe("above");
    expect(marketingComparison(null, product())).toBe("unknown");
  });
});

describe("safe cross-product scenarios and affordability", () => {
  it("sums loan cash separately from card limits and never calls limits cash", () => {
    const card = item({
      product: product({
        id: "card",
        name: "Synthetic Card",
        amount_kind: "credit_limit",
        product_type: "credit_card",
      }),
      amounts: { conservative: 3000, medium: 5000, expanded: 10000 },
    });
    const result = calculateTierScenario([item(), card], "medium", personal);
    expect(result.cashTotal).toBe(10000);
    expect(result.revolvingLimitTotal).toBe(5000);
    expect(result.paymentLow).toBeNull();
    expect(result.unknownPaymentProducts.join(" ")).toContain("revolving balance/payment unknown");
    expect(result.scenarioDtiHigh).toBeNull();
  });
  it("does not convert unknown product amounts into zero", () => {
    const unknown = item({
      product: product({ id: "unknown-loan" }),
      amounts: { conservative: null, medium: null, expanded: null },
    });
    const result = calculateTierScenario([item(), unknown], "medium", personal);
    expect(result.cashTotal).toBeNull();
    expect(result.knownCashSubtotal).toBe(10000);
    expect(result.unknownAmountProducts).toHaveLength(1);
  });
  it("calculates personal DTI only when all payments and goal inputs are known", () => {
    const result = calculateTierScenario([item()], "medium", personal);
    expect(result.paymentLow).toBe(869.88);
    expect(result.scenarioDtiLow).toBe(27.4);
    expect(result.scenarioDtiHigh).toBe(28.5);
    expect(result.remainingMonthlyIncomeLow).toBe(3573.65);
    expect(result.affordabilityNote).toContain("No lender DTI definition");
  });
  it("keeps affordability unknown when a selected loan lacks documented terms", () => {
    const result = calculateTierScenario([item({ termMonths: null })], "medium", personal);
    expect(result.paymentLow).toBeNull();
    expect(result.scenarioDtiLow).toBeNull();
  });
  it("uses only the selected business cash flow and never another business's income", () => {
    const businessA = {
      goalType: "business" as const,
      monthlyGrossIncome: null,
      existingMonthlyDebtPayments: null,
      monthlyNetCashFlow: 8000,
      provenance: "Business A self-reported",
    };
    const businessB = { ...businessA, monthlyNetCashFlow: null, provenance: "Business B unknown" };
    expect(calculateTierScenario([item()], "medium", businessA).remainingBusinessCashFlowHigh).toBe(
      7130.12,
    );
    const unknown = calculateTierScenario([item()], "medium", businessB);
    expect(unknown.remainingBusinessCashFlowHigh).toBeNull();
    expect(unknown.affordabilityNote).toContain("Business B unknown");
  });
});

describe("sequencing safeguards", () => {
  it("marks pull and relationship sequencing uncertain when evidence is missing", () => {
    const evaluation = {
      ...emptyEvaluation,
      conditions: [
        {
          rule_id: "m",
          rule_key: "min_membership_months",
          label: "Membership",
          required: "6",
          observed: "Unknown",
          outcome: "unknown" as const,
          explanation: "Unknown",
          source_tier: "verified_primary" as const,
          source_title: "Doc",
          source_url: "https://example.com",
          verified_on: "2026-11-01",
          stale: false,
        },
      ],
    };
    const note = sequencingNote(product(), evaluation);
    expect(note).toContain("sequencing is uncertain");
    expect(note).toContain("Membership");
  });
  it("does not infer an application timing advantage from a documented hard pull", () => {
    expect(sequencingNote(product({ pull_type: "hard" }), emptyEvaluation)).toContain(
      "does not assume a timing advantage",
    );
  });
});

describe("master audit payment guards", () => {
  it("refuses a missing or reversed APR endpoint", () => {
    expect(documentedPaymentRange(product({ published_apr_max: null }), 10000, 12).low).toBeNull();
    expect(documentedPaymentRange(product({ published_apr_min: 25 }), 10000, 12).low).toBeNull();
  });
  it("refuses amounts outside the published range and fractional terms", () => {
    expect(documentedPaymentRange(product(), 60000, 12).low).toBeNull();
    expect(amortizingPayment(10000, 8, 12.5)).toBeNull();
  });
  it("keeps unknown amount kinds out of cash and revolving totals", () => {
    const result = calculateTierScenario(
      [item({ product: product({ amount_kind: "unknown" }) })],
      "medium",
      personal,
    );
    expect(result.cashTotal).toBeNull();
    expect(result.revolvingLimitTotal).toBeNull();
    expect(result.knownRevolvingSubtotal).toBe(0);
  });
});

describe("funding scenario integrity", () => {
  it("excludes duplicate requests rather than inflating totals", () => {
    const result = calculateTierScenario([item(), item()], "medium", personal);
    expect(result.cashTotal).toBeNull();
    expect(result.revolvingLimitTotal).toBeNull();
    expect(result.knownCashSubtotal).toBe(0);
    expect(result.paymentLow).toBeNull();
    expect(result.unknownAmountProducts).toHaveLength(1);
  });

  it("rejects invalid marketing ranges and noninteger advertised terms", () => {
    for (const invalid of [
      product({ published_min_amount: 50000, published_max_amount: 1000 }),
      product({ published_min_amount: -1 }),
      product({ published_max_amount: NaN }),
    ]) {
      expect(marketingComparison(10000, invalid)).toBe("unknown");
      expect(documentedPaymentRange(invalid, 10000, 12).low).toBeNull();
    }
    expect(
      documentedPaymentRange(product({ published_term_min_months: 11.5 }), 10000, 12).low,
    ).toBeNull();
  });

  it("keeps both totals unknown for an unknown product amount and amount kind", () => {
    const result = calculateTierScenario(
      [
        item({
          product: product({ amount_kind: "unknown" }),
          amounts: { conservative: null, medium: null, expanded: null },
        }),
      ],
      "medium",
      personal,
    );
    expect(result.cashTotal).toBeNull();
    expect(result.revolvingLimitTotal).toBeNull();
  });
});

describe("planner evidence freshness and review integrity", () => {
  it("withholds calculations when any cited amount, APR or term source is stale or invalid", () => {
    for (const patch of [
      { apr_as_of: "2026-01-01" },
      { term_as_of: "2026-12-02" },
      { apr_source_url: "http://example.com/loan" },
      { term_source_url: "https://user:pass@example.com/loan" },
      { source_verified_on: null },
    ]) {
      expect(documentedPaymentRange(product(patch), 10000, 12).low).toBeNull();
    }
    expect(marketingComparison(10000, product({ source_verified_on: "2026-01-01" }))).toBe(
      "unknown",
    );
    expect(
      calculateTierScenario(
        [item({ product: product({ apr_as_of: "2026-01-01" }) })],
        "medium",
        personal,
      ).scenarioDtiHigh,
    ).toBeNull();
  });

  it("requires a current source before claiming an inquiry type", () => {
    expect(currentPlannerPull(product({ pull_type: "hard" }))).toBe("hard");
    const stale = product({ pull_type: "hard", pull_risk_verified_on: "2026-01-01" });
    expect(currentPlannerPull(stale)).toBe("unknown");
    expect(sequencingNote(stale, emptyEvaluation)).toContain("Credit-pull type is Unknown");
  });

  it("binds item review to exact product evidence, amounts, goal and evaluation", () => {
    const draft = { ...item(), assumption: "Synthetic planning note" };
    const review = plannerItemReviewKey("goal-a", draft, emptyEvaluation, personal, now);
    expect(plannerProductReviewKey(product())).toBe(plannerProductReviewKey(product()));
    expect(plannerProductReviewKey(product({ apr_as_of: "2026-11-02" }))).not.toBe(
      plannerProductReviewKey(product()),
    );
    for (const changed of [
      { ...draft, amounts: { ...draft.amounts, medium: 11000 } },
      { ...draft, termMonths: 24 },
      { ...draft, assumption: "Changed note" },
      { ...draft, product: product({ published_apr_max: 21 }) },
    ]) {
      expect(plannerItemReviewKey("goal-a", changed, emptyEvaluation, personal, now)).not.toBe(
        review,
      );
    }
    expect(plannerItemReviewKey("goal-b", draft, emptyEvaluation, personal, now)).not.toBe(review);
    expect(
      plannerItemReviewKey(
        "goal-a",
        draft,
        { ...emptyEvaluation, summary: "Changed" },
        personal,
        now,
      ),
    ).not.toBe(review);
    expect(
      plannerItemReviewKey(
        "goal-a",
        draft,
        emptyEvaluation,
        { ...personal, monthlyGrossIncome: 6000 },
        now,
      ),
    ).not.toBe(review);
    expect(
      plannerItemReviewKey("goal-a", draft, emptyEvaluation, personal, new Date("2026-12-02")),
    ).not.toBe(review);
  });
});

describe("APR sensitivity and exact advertised term choices", () => {
  it("never presents marketed APR as a quoted payment or guaranteed bounds", () => {
    const estimate = documentedPaymentRange(product(), 10000, 12, now);
    expect(estimate.low).toBe(869.88);
    expect(estimate.reason).toContain("treats marketed APR as the nominal annual interest rate");
    expect(estimate.reason).toContain("not the lender’s actual payment");
    expect(calculateTierScenario([item()], "medium", personal, now).affordabilityNote).toContain(
      "Personal goal sensitivity only",
    );
  });

  it("withholds unsupported intermediate options when the exact reviewed source documents choices", () => {
    const lead = DATED_TERM_LEADS[0]!;
    const prosper = product({
      id: lead.productId,
      official_url: "https://www.prosper.com/personal-loans",
      apr_source_url: "https://www.prosper.com/personal-loans",
      published_term_min_months: lead.minMonths,
      published_term_max_months: lead.maxMonths,
      term_source_url: lead.sourceUrl,
      term_as_of: lead.asOf,
    });
    expect(reviewedTermOptions(prosper, now)).toEqual([24, 36, 48, 60, 72]);
    expect(documentedPaymentRange(prosper, 10000, 36, now).low).not.toBeNull();
    expect(documentedPaymentRange(prosper, 10000, 30, now).low).toBeNull();
    expect(reviewedTermOptions({ ...prosper, term_as_of: "2026-11-27" }, now)).toBeUndefined();
    expect(reviewedTermOptions({ ...prosper, id: "another-product" }, now)).toBeUndefined();
  });

  it("requires complete term endpoints, same-lender evidence, and a valid APR range", () => {
    for (const patch of [
      { published_term_min_months: null },
      { published_term_max_months: null },
      { term_source_url: "https://unrelated.example/loan" },
      { apr_source_url: "https://unrelated.example/rates" },
      { published_apr_max: 101 },
      { published_apr_min: -1 },
    ])
      expect(documentedPaymentRange(product(patch), 10000, 12, now).low).toBeNull();
  });

  it("never amortizes SoFi's offer-based fixed-fee working capital as an APR loan", () => {
    const fixedFee = product({ id: SOFI_BUSINESS_ID, product_type: "business_loan" });
    expect(documentedPaymentRange(fixedFee, 10000, 12, now)).toMatchObject({
      low: null,
      high: null,
      reason: expect.stringContaining("actual repayment schedule"),
    });
  });
});

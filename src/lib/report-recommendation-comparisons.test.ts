import { describe, expect, it } from "vitest";
import {
  bureauComparisonReferences,
  creditEvidenceMetrics,
  reportFundingContext,
} from "./report-recommendation-comparisons";
import { evaluateRule, type Facts, type Rule } from "./match-engine";
import { creditCompatibility } from "./report-only-screening";

const now = new Date("2026-11-29T12:00:00Z");
const facts: Facts = {
  scores: [],
  bureau: {
    transunion: { open_tradelines: 4 },
    experian: { open_tradelines: 1 },
  },
  answers: {},
  criticalWarnings: [],
  applicationMode: "individual",
};
const rule: Rule = {
  id: "synthetic-rule",
  product_id: "synthetic-product",
  rule_key: "min_open_tradelines",
  bureau: null,
  score_model: null,
  lookback_months: null,
  threshold: 2,
  source_tier: "verified_primary",
  source_title: "Synthetic source",
  source_url: "https://example.com",
  verified_on: "2026-11-01",
  stale_after_days: 90,
  application_mode: "individual",
};

describe("report recommendation comparisons", () => {
  it("compares unscoped report criteria without changing the unknown result", () => {
    const condition = evaluateRule(rule, facts, now);
    expect(condition.outcome).toBe("unknown");
    const references = bureauComparisonReferences([rule], [condition], facts, now);
    expect(references[0]?.comparisons.map((entry) => entry.outcome)).toEqual([
      "pass",
      "fail",
      "unknown",
    ]);
    const compatibility = creditCompatibility([condition]);
    expect(compatibility.met).toEqual([]);
    expect(creditEvidenceMetrics(compatibility)).toMatchObject({
      trackedAreas: 8,
      documentedCoveragePct: 13,
      resolvedCoveragePct: 0,
      metAmongResolvedPct: null,
    });
  });

  it("excludes stale, conflicting or explicitly scoped rules from sensitivity analysis", () => {
    const condition = evaluateRule(rule, facts, now);
    expect(
      bureauComparisonReferences([rule], [{ ...condition, stale: true }], facts, now),
    ).toEqual([]);
    expect(
      bureauComparisonReferences(
        [rule],
        [{ ...condition, explanation: "Conflicting current requirements." }],
        facts,
        now,
      ),
    ).toEqual([]);
    expect(
      bureauComparisonReferences([{ ...rule, bureau: "transunion" }], [condition], facts, now),
    ).toEqual([]);
  });

  it("counts unknown and absent evidence separately rather than treating it as approval", () => {
    const condition = evaluateRule({ ...rule, bureau: "transunion" }, facts, now);
    expect(creditEvidenceMetrics(creditCompatibility([condition]))).toEqual({
      trackedAreas: 8,
      metAreas: 1,
      documentedCoveragePct: 13,
      resolvedCoveragePct: 13,
      metAmongResolvedPct: 100,
    });
    expect(creditEvidenceMetrics(creditCompatibility([])).metAmongResolvedPct).toBeNull();
  });

  it("compares report funding references per bureau and keeps missing amounts unknown", () => {
    const characteristics = {
      accountCount: 4,
      openAccountCount: 4,
      oldestMonths: 36,
      averageMonths: 12,
      newAccounts3mo: 0,
      newAccounts6mo: 0,
      newAccounts12mo: 1,
      newAccounts24mo: 2,
      ownedOpenRevolvingCount: 2,
      ownedRevolvingTotalLimit: 12000,
      ownedRevolvingHighestLimit: 8000,
      ownedRevolvingAverageLimit: 6000,
      ownedRevolvingBalance: 3000,
    };
    const profiles = [
      { bureau: "transunion" as const, characteristics },
      { bureau: "experian" as const, characteristics: null },
      {
        bureau: "equifax" as const,
        characteristics: { ...characteristics, ownedRevolvingBalance: 11000 },
      },
    ];
    const range = { min: 2000, max: 10000 };
    expect(reportFundingContext("personal_loan", profiles, range)).toEqual([
      {
        bureau: "transunion",
        reference: "reported_balance",
        amount: 3000,
        comparison: "within_range",
      },
      {
        bureau: "experian",
        reference: "reported_balance",
        amount: null,
        comparison: "unknown",
      },
      {
        bureau: "equifax",
        reference: "reported_balance",
        amount: 11000,
        comparison: "above_range",
      },
    ]);
    expect(reportFundingContext("credit_card", profiles, null)[0]).toMatchObject({
      reference: "existing_limit",
      amount: 8000,
      comparison: "unknown",
    });
    expect(reportFundingContext("business_loan", profiles, range)).toEqual([]);
  });
});

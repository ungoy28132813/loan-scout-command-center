import { describe, expect, it } from "vitest";
import {
  compareCreditCompatibility,
  creditCompatibility,
  latestTriMerge,
  screenReportProducts,
  triMergeFacts,
} from "./report-only-screening";
import type { FactField, FactReport } from "./report-facts";
import type { Condition, Rule } from "./match-engine";

const now = new Date("2026-11-29T12:00:00Z");
const report: FactReport = {
  id: "synthetic",
  report_date: "2026-11-20",
  created_at: "2026-11-20",
  extraction_status: "verified",
  report_type: "tri_merge",
};
const field: FactField = {
  report_id: report.id,
  bureau: "transunion",
  field_key: "score",
  score_model: "FICO 8",
  value: 710,
  status: "verified",
  needs_review: false,
};
const rule: Rule = {
  id: "rule",
  product_id: "p",
  rule_key: "min_score",
  bureau: "transunion",
  score_model: "FICO 8",
  threshold: 650,
  lookback_months: null,
  source_tier: "verified_primary",
  source_title: "Synthetic evidence",
  source_url: "https://example.com",
  verified_on: "2026-11-01",
  stale_after_days: 90,
};
const product = { id: "p", product_type: "credit_card", research_status: "verified" };

describe("report-only screening", () => {
  it("does not substitute an older verified report for an unverified latest report", () => {
    expect(() =>
      latestTriMerge(
        [
          report,
          {
            ...report,
            id: "new",
            report_date: "2026-11-21",
            extraction_status: "complete_unverified",
          },
        ],
        now,
      ),
    ).toThrow("staff verification");
  });
  it("rejects ambiguous or invalid report dates", () => {
    expect(() => latestTriMerge([report, { ...report, id: "other" }], now)).toThrow("Multiple");
    expect(() => latestTriMerge([{ ...report, report_date: "2026-02-30" }], now)).toThrow(
      "invalid date",
    );
  });
  it("uses only the selected tri-merge and never splices other reports", () => {
    const facts = triMergeFacts(
      report,
      [field, { ...field, report_id: "other", bureau: "experian", value: 800 }],
      {},
      now,
    );
    expect(facts.scores).toEqual([{ bureau: "transunion", model: "FICO 8", value: 710 }]);
    expect(facts.criticalWarnings).toHaveLength(2);
  });
  it("excludes personal credit lines and keeps non-report answers unknown", () => {
    const facts = triMergeFacts(report, [field], {}, now);
    const rows = screenReportProducts(
      [product, { ...product, id: "excluded", product_type: "personal_line_of_credit" }],
      [rule, { ...rule, id: "income", rule_key: "min_annual_income", threshold: 100 }],
      { ...facts, answers: { annual_income: 99999 }, applicationMode: "individual" },
      now,
      [],
    );
    expect(rows).toHaveLength(1);
    expect(rows[0]?.conditions.map((condition) => condition.outcome)).toEqual(["pass", "unknown"]);
    expect(rows[0]).not.toHaveProperty("score");
    expect(rows[0]).not.toHaveProperty("status");
  });
  it("does not substitute VantageScore or an inferred individual application", () => {
    const facts = triMergeFacts(report, [{ ...field, score_model: "VantageScore 3.0" }], {}, now);
    const rows = screenReportProducts(
      [product],
      [rule, { ...rule, id: "individual", application_mode: "individual" }],
      facts,
      now,
      [],
    );
    expect(rows[0]?.unknowns).toBe(2);
  });
});

describe("documented credit compatibility ranking", () => {
  const condition = (
    rule_key: string,
    outcome: Condition["outcome"] = "pass",
    extra: Partial<Condition> = {},
  ): Condition => ({
    rule_id: rule_key,
    rule_key,
    label: rule_key,
    required: "Synthetic criterion",
    observed: "Synthetic observation",
    outcome,
    explanation: "Synthetic test only",
    source_tier: "verified_primary",
    source_title: "Synthetic evidence",
    source_url: "https://example.com",
    verified_on: "2026-11-01",
    stale: false,
    ...extra,
  });

  it("ranks broader documented compatibility above a single met credit area", () => {
    const narrow = creditCompatibility([condition("min_score")]);
    const broad = creditCompatibility([
      condition("min_score"),
      condition("max_utilization_pct"),
      condition("max_inquiries"),
    ]);
    expect(broad.met).toHaveLength(3);
    expect(compareCreditCompatibility(broad, narrow)).toBeLessThan(0);
  });

  it("does not inflate ranking through repeat bureau rules or related payment metrics", () => {
    const repeated = creditCompatibility([
      condition("min_score"),
      condition("min_score", "pass", { rule_id: "second" }),
      condition("max_late_payments"),
      condition("max_delinquent_accounts"),
    ]);
    expect(repeated.met).toEqual(["Credit score", "Payment history"]);
    expect(repeated.notDocumented).toHaveLength(6);
  });

  it("marks a credit area partial when one condition is met and another is unknown", () => {
    const partial = creditCompatibility([
      condition("min_score"),
      condition("min_score", "unknown"),
    ]);
    const met = creditCompatibility([condition("min_score")]);
    expect(partial.partial).toEqual(["Credit score"]);
    expect(partial.met).toEqual([]);
    expect(compareCreditCompatibility(met, partial)).toBeLessThan(0);
  });

  it("places a documented failure below products with no usable evidence", () => {
    const failed = creditCompatibility([
      condition("min_score"),
      condition("max_inquiries", "fail"),
      condition("max_inquiries", "pass"),
    ]);
    const none = creditCompatibility([]);
    expect(failed.unmet).toEqual(["Inquiries"]);
    expect(compareCreditCompatibility(none, failed)).toBeLessThan(0);
  });

  it("ignores secondary evidence and non-report criteria and never credits stale evidence", () => {
    const result = creditCompatibility([
      condition("min_score", "pass", { stale: true }),
      condition("max_collections", "pass", { source_tier: "secondary_source" }),
      condition("min_annual_income"),
      condition("max_chargeoffs", "fail", { stale: true }),
    ]);
    expect(result.met).toEqual([]);
    expect(result.unmet).toEqual([]);
    expect(result.unknown).toEqual(["Credit score", "Charge-offs"]);
    expect(result.group).toBe(2);
  });

  it("leaves unknown-only and undocumented products tied rather than favoring missing rules", () => {
    const unknown = creditCompatibility([condition("min_score", "unknown")]);
    expect(compareCreditCompatibility(unknown, creditCompatibility([]))).toBe(0);
  });

  it("ranks actual screening results by credit evidence and keeps pending research advisory", () => {
    const facts = triMergeFacts(report, [field], {}, now);
    const products = [
      { ...product, id: "a" },
      { ...product, id: "z" },
      { ...product, id: "b" },
    ];
    const rules = [
      { ...rule, id: "a-score", product_id: "a" },
      { ...rule, id: "z-score", product_id: "z" },
      {
        ...rule,
        id: "z-util",
        product_id: "z",
        rule_key: "max_utilization_pct",
        threshold: 30,
        score_model: null,
      },
      { ...rule, id: "b-score", product_id: "b", threshold: 800 },
    ];
    const rows = screenReportProducts(
      products,
      rules,
      { ...facts, bureau: { transunion: { utilization_pct: 10 } } },
      now,
      [
        {
          id: "pending",
          product_id: "a",
          review_status: "pending",
          evidence_status: "primary_source_pending_owner",
          representable: true,
        },
      ],
    );
    expect(rows.map((row) => row.product.id)).toEqual(["z", "a", "b"]);
    expect(rows[0]?.compatibility.met).toHaveLength(2);
    expect(rows[1]?.pending).toBe(1);
    expect(rows[1]?.compatibility.met).toHaveLength(1);
    expect(rows[2]?.compatibility.unmet).toEqual(["Credit score"]);
  });
});

describe("explicit application scenario", () => {
  it("evaluates individual-only rules conditionally and excludes joint-only rules", () => {
    const facts = triMergeFacts(report, [field], {}, now);
    const individualRule: Rule = { ...rule, application_mode: "individual" };
    const jointRule: Rule = {
      ...rule,
      id: "joint",
      application_mode: "joint",
      threshold: 800,
    };
    const rules = [individualRule, jointRule];
    const neutral = screenReportProducts([product], rules, facts, now, []);
    const conditional = screenReportProducts([product], rules, facts, now, [], "individual");
    expect(neutral[0]?.compatibility.met).toEqual([]);
    expect(conditional[0]?.compatibility.met).toEqual(["Credit score"]);
    expect(conditional[0]?.conditions).toHaveLength(1);
    expect(conditional[0]?.compatibility.unmet).toEqual([]);
  });

  it("never supplies income or relationship facts in an individual scenario", () => {
    const facts = triMergeFacts(report, [field], {}, now);
    const rows = screenReportProducts(
      [product],
      [
        { ...rule, application_mode: "individual" },
        { ...rule, id: "income", rule_key: "min_annual_income", threshold: 1 },
      ],
      { ...facts, answers: { annual_income: 100000 } },
      now,
      [],
      "individual",
    );
    expect(rows[0]?.conditions.map((condition) => condition.outcome)).toEqual(["pass", "unknown"]);
  });
});

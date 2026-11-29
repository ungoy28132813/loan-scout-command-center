import { describe, expect, it } from "vitest";
import { latestTriMerge, screenReportProducts, triMergeFacts } from "./report-only-screening";
import type { FactField, FactReport } from "./report-facts";
import type { Rule } from "./match-engine";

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

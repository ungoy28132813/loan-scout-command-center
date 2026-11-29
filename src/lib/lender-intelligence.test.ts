import { describe, expect, it } from "vitest";
import { gatedPct, isRuleStale, ruleCoverage, MIN_SAMPLE } from "./lender-intelligence";

describe("lender intelligence", () => {
  it("hides aggregates below the minimum sample of 5", () => {
    expect(MIN_SAMPLE).toBe(5);
    expect(gatedPct(80, 4)).toMatch(/^Hidden/);
    expect(gatedPct(80, 5)).toBe("80% of 5 verified");
  });
  it("cannot lower the threshold below 5", () => {
    expect(gatedPct(50, 2, 1)).toMatch(/^Hidden/);
  });
  it("never shows a value that is unknown", () => {
    expect(gatedPct(null, 50)).toMatch(/^Hidden/);
  });
  it("flags lenders with no active rules even when candidates are pending", () => {
    const c = ruleCoverage(
      [
        { id: "L1", name: "A" },
        { id: "L2", name: "B" },
      ],
      [{ id: "P1", lender_id: "L1" }],
      [],
      [{ product_id: "P1", review_status: "pending" }],
    );
    expect(c[0]).toMatchObject({ status: "no_active_rules", pendingCandidates: 1, activeRules: 0 });
    expect(c[1]?.status).toBe("no_products");
  });
  it("counts stale active rules", () => {
    const today = new Date("2026-11-20T00:00:00Z");
    expect(isRuleStale("2026-01-01", 90, today)).toBe(true);
    expect(isRuleStale("2026-11-01", 90, today)).toBe(false);
    const c = ruleCoverage(
      [{ id: "L1", name: "A" }],
      [{ id: "P1", lender_id: "L1" }],
      [
        {
          product_id: "P1",
          approval_status: "active",
          verified_on: "2026-01-01",
          stale_after_days: 90,
        },
      ],
      [],
      today,
    );
    expect(c[0]).toMatchObject({ status: "has_rules", activeRules: 1, staleRules: 1 });
  });
});

import { conflictingRuleProducts, productHistory } from "./lender-intelligence";
describe("productHistory", () => {
  const today = new Date("2026-11-20");
  const rules = [
    {
      id: "r1",
      product_id: "p1",
      rule_key: "min_score",
      version: 1,
      supersedes: null,
      approval_status: "retired",
      verified_on: "2025-01-01",
      stale_after_days: 180,
      source_url: "https://x",
      source_title: "A",
      effective_date: null,
      created_at: "2025-01-01",
    },
    {
      id: "r2",
      product_id: "p1",
      rule_key: "min_score",
      version: 2,
      supersedes: "r1",
      approval_status: "active",
      verified_on: "2026-01-01",
      stale_after_days: 180,
      source_url: "https://x",
      source_title: "A",
      effective_date: null,
      created_at: "2026-01-01",
    },
    {
      id: "r3",
      product_id: "p2",
      rule_key: "max_dti_pct",
      version: 1,
      supersedes: null,
      approval_status: "active",
      verified_on: "2026-11-01",
      stale_after_days: 180,
      source_url: "https://y",
      source_title: "B",
      effective_date: null,
      created_at: "2026-11-01",
    },
  ];
  const cands = [
    {
      id: "c1",
      product_id: "p1",
      criterion: "FICO 08 >= 600",
      review_status: "pending",
      verified_on: "2026-11-16",
      source_url: "https://z",
      source_title: "C",
      reviewed_at: null,
      created_at: "2026-11-16",
    },
  ];
  it("keeps products isolated and orders newest first", () => {
    const h = productHistory("p1", rules, cands, today);
    expect(h.map((e) => e.id)).toEqual(["c1", "r2", "r1"]);
  });
  it("marks an active rule verified over 180 days ago as stale", () => {
    expect(productHistory("p1", rules, cands, today).find((e) => e.id === "r2")?.freshness).toBe(
      "stale",
    );
    expect(productHistory("p2", rules, [], today)[0]?.freshness).toBe("fresh");
  });
  it("pending source items stay pending and have no freshness", () => {
    const c = productHistory("p1", rules, cands, today).find((e) => e.id === "c1");
    expect(c?.status).toBe("pending");
    expect(c?.freshness).toBe("not_applicable");
  });
});

describe("evidence-safe intelligence", () => {
  const today = new Date("2026-11-29T00:00:00Z");

  it("requires a valid checked date and positive integer freshness window", () => {
    for (const date of ["", "invalid", "2026-02-30", "2026-11-30"]) {
      expect(isRuleStale(date, 180, today)).toBe(true);
    }
    for (const days of [0, -1, NaN, Infinity, 1.5]) {
      expect(isRuleStale("2026-11-29", days, today)).toBe(true);
    }
  });

  it("counts distinct products, not rules, and rejects future effective dates", () => {
    const rule = {
      product_id: "P1",
      approval_status: "active",
      verified_on: "2026-11-28",
      stale_after_days: 180,
    };
    const coverage = ruleCoverage(
      [{ id: "L1", name: "Synthetic" }],
      [
        { id: "P1", lender_id: "L1" },
        { id: "P2", lender_id: "L1" },
        { id: "P3", lender_id: "L1" },
      ],
      [
        rule,
        { ...rule },
        { ...rule, product_id: "P2", effective_date: "2026-12-01" },
        { ...rule, product_id: "P3", verified_on: "invalid" },
      ],
      [],
      today,
    );
    expect(coverage[0]).toMatchObject({
      activeRules: 4,
      staleRules: 2,
      productsWithCurrentRules: 1,
      productsWithoutCurrentRules: 2,
    });
  });

  it("never renders invalid aggregate percentages or invalid sample counts", () => {
    for (const value of [NaN, Infinity, -1, 101]) {
      expect(gatedPct(value, 10)).toMatch(/^Hidden/);
    }
    for (const count of [NaN, Infinity, 5.5]) {
      expect(gatedPct(80, count)).toMatch(/^Hidden/);
    }
    expect(gatedPct(80, 4, NaN)).toMatch(/^Hidden/);
  });
});

describe("exact-scope conflict review", () => {
  const today = new Date("2026-11-29T00:00:00Z");
  const base = {
    product_id: "P1",
    approval_status: "active",
    verified_on: "2026-11-28",
    stale_after_days: 180,
    rule_key: "min_score",
    bureau: "transunion",
    score_model: "FICO 8",
    threshold: 600,
  };

  it("flags differing current thresholds, not identical repeated evidence", () => {
    expect([...conflictingRuleProducts([base, { ...base, threshold: 650 }], today)]).toEqual([
      "P1",
    ]);
    expect(conflictingRuleProducts([base, { ...base }], today).size).toBe(0);
  });

  it("isolates products, bureau, score model, application mode and time window", () => {
    const otherScopes = [
      { product_id: "P2" },
      { bureau: "experian" },
      { score_model: "FICO 9" },
      { application_mode: "joint" },
      { lookback_months: 6 },
    ];
    for (const scope of otherScopes) {
      expect(
        conflictingRuleProducts([base, { ...base, ...scope, threshold: 650 }], today).size,
      ).toBe(0);
    }
  });

  it("does not treat pending, expired or future rules as current contradictions", () => {
    for (const patch of [
      { approval_status: "proposed" },
      { verified_on: "2025-11-29" },
      { effective_date: "2026-12-01" },
    ]) {
      expect(
        conflictingRuleProducts([base, { ...base, ...patch, threshold: 650 }], today).size,
      ).toBe(0);
    }
  });

  it("normalizes state list order without merging distinct state lists", () => {
    const states = {
      ...base,
      rule_key: "allowed_states",
      threshold: null,
      text_threshold: "FL,NY",
    };
    expect(
      conflictingRuleProducts([states, { ...states, text_threshold: "NY, FL" }], today).size,
    ).toBe(0);
    expect(
      conflictingRuleProducts([states, { ...states, text_threshold: "FL,CA" }], today).size,
    ).toBe(1);
  });
});

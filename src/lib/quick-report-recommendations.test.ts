import { describe, expect, it } from "vitest";
import { provisionalReportFacts, quickReportRecommendations } from "./quick-report-recommendations";
import type { ParseResult, ExtractedTradeline } from "./credit-report-parser/types";
import type { StoredResearchCandidate } from "./pending-research";
import type { Rule } from "./match-engine";
import { PREPARATION_NOTES } from "./priority-preparation";
import { reportPlanningRange } from "./report-planning-range";
import { unknownModelScoreReferences } from "./report-score-exploration";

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
    expect(facts.bureau.transunion?.["collections_count"]).toBe(1);
    expect(facts.answers).toEqual({});
    expect(facts.applicationMode).toBe("unknown");
  });

  it("does not substitute a score model or choose conflicting readings", () => {
    const score = report.scores[0]!;
    expect(
      provisionalReportFacts({ ...report, scores: [{ ...score, model: null }] }, now).scores,
    ).toEqual([]);
    expect(
      provisionalReportFacts({ ...report, scores: [score, { ...score, value: 730 }] }, now).scores,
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

const card = {
  id: "synthetic-card",
  name: "Synthetic card",
  product_type: "credit_card",
  research_status: "verified",
  lenders: { name: "Synthetic lender" },
  amount_kind: "credit_limit",
  published_min_amount: 1000,
  published_max_amount: 8000,
  official_url: "https://example.com/card",
  source_verified_on: "2026-11-01",
};
const account = (creditLimit: number): ExtractedTradeline => ({
  bureau: "transunion",
  creditor: "Synthetic creditor",
  last4: null,
  accountType: "revolving",
  balance: 100,
  creditLimit,
  isOpen: true,
  lateCount: 0,
  isCollection: false,
  isChargeoff: false,
  reconcileKey: `synthetic-${creditLimit}`,
  page: 2,
  needsReview: false,
  metadata: {
    ownership: "individual",
    ownershipPage: 2,
    openedOn: null,
    openedPage: null,
    reportedOn: null,
    reportedPage: null,
  },
});

describe("individualized report-only planning", () => {
  it("uses existing individual limits, clips published bounds and never sums bureau duplicates", () => {
    const input = {
      ...report,
      tradelines: [
        account(3000),
        account(10000),
        { ...account(10000), bureau: "experian" as const },
        { ...account(50000), needsReview: true },
      ],
    };
    expect(reportPlanningRange(input, card, now, false)).toMatchObject({
      min: 3000,
      max: 8000,
      publishedBoundsApplied: true,
    });
    expect(
      quickReportRecommendations(input, [card], [], [], now).rows[0]?.planningRange,
    ).toMatchObject({
      min: 3000,
      max: 8000,
    });
  });

  it("applies either published endpoint without inventing the other", () => {
    const input = { ...report, tradelines: [account(3000), account(10000)] };
    const maxOnly = { ...card, published_min_amount: null };
    const minOnly = { ...card, published_min_amount: 5000, published_max_amount: null };
    expect(reportPlanningRange(input, maxOnly, now, false)).toMatchObject({
      min: 3000,
      max: 8000,
      publishedBoundsApplied: true,
    });
    expect(reportPlanningRange(input, minOnly, now, false)).toMatchObject({
      min: 5000,
      max: 10000,
      publishedBoundsApplied: true,
    });
    expect(
      reportPlanningRange(input, { ...maxOnly, published_max_amount: 2000 }, now, false),
    ).toBeNull();
    expect(
      reportPlanningRange(input, { ...maxOnly, source_verified_on: "2025-11-01" }, now, false),
    ).toMatchObject({ min: 3000, max: 10000, publishedBoundsApplied: false });
  });

  it("withholds scenarios for conflicts, stale reports and business borrowing", () => {
    const input = { ...report, tradelines: [account(4000)] };
    expect(reportPlanningRange(input, card, now, true)).toBeNull();
    expect(
      reportPlanningRange({ ...input, reportDate: "2025-11-01" }, card, now, false),
    ).toBeNull();
    expect(
      reportPlanningRange(input, { ...card, product_type: "business_credit_card" }, now, false),
    ).toBeNull();
    expect(
      reportPlanningRange(input, { ...card, published_min_amount: 5000 }, now, false),
    ).toBeNull();
  });
});

describe("missing score model conditional exploration", () => {
  const input: ParseResult = {
    ...report,
    scores: [
      {
        ...report.scores[0]!,
        model: null,
        needsReview: true,
        confidence: "low",
        evidence: "Auto: page 1, exact score model not stated",
      },
    ],
    diagnostics: {
      layout: "classic_3b",
      accountBlocks: 0,
      inquiryEntries: 0,
      inquiriesReconciled: true,
      paymentCells: 0,
      paymentCellsClassified: 0,
    },
  };
  const note: StoredResearchCandidate = {
    id: "synthetic-note",
    product_id: card.id,
    review_status: "kept_as_note",
    evidence_status: "primary_source_pending_owner",
    representable: false,
    seed_key: "synthetic-score-floor",
    criterion: "FICO score at least 660.",
    scope: "Synthetic",
    source_title: "Synthetic lender source",
    source_url: "https://example.com",
    source_locator: null,
    version_label: null,
    stale_after_days: 180,
    verified_on: "2026-11-01",
    effective_date: null,
    not_enforced_reason: null,
    rule_key: "min_score",
    threshold: 660,
    bureau: null,
    score_model: null,
    lookback_months: null,
  };
  it("prioritizes a conditional numerical reference without creating a score pass", () => {
    expect(unknownModelScoreReferences(input, [note], now)).toHaveLength(1);
    const result = quickReportRecommendations(
      input,
      [{ ...card, id: "aaa", name: "A no evidence" }, card],
      [],
      [note],
      now,
    );
    expect(result.facts.scores).toEqual([]);
    expect(result.rows[0]?.product.id).toBe(card.id);
    expect(result.rows[0]?.tier).toBe(2);
    expect(result.rows[0]?.modelUnknownReasons).toHaveLength(1);
  });
  it("does not prioritize a numerical threshold that conflicts with the retained source text", () => {
    for (const criterion of [
      "FICO score at least 660.",
      "FICO score of 620 or higher (FICO version not disclosed)",
    ]) {
      expect(
        unknownModelScoreReferences(input, [{ ...note, criterion, threshold: 600 }], now),
      ).toEqual([]);
    }
    expect(unknownModelScoreReferences(input, [{ ...note, threshold: null }], now)).toEqual([]);
  });
  it("does not use conflicts, secondary sources, stale notes or a favorable bureau only", () => {
    expect(
      unknownModelScoreReferences(
        { ...input, warnings: ["Conflicting score readings"] },
        [note],
        now,
      ),
    ).toEqual([]);
    expect(
      unknownModelScoreReferences(
        input,
        [{ ...note, evidence_status: "secondary_source_pending_owner" }],
        now,
      ),
    ).toEqual([]);
    expect(
      unknownModelScoreReferences(input, [{ ...note, verified_on: "2025-11-01" }], now),
    ).toEqual([]);
    expect(
      unknownModelScoreReferences(
        {
          ...input,
          scores: [...input.scores, { ...input.scores[0]!, bureau: "equifax", value: 600 }],
        },
        [note],
        now,
      ),
    ).toEqual([]);
  });
});

describe("unsecured borrowing and conditional business scenarios", () => {
  const loan = { ...card, product_type: "personal_loan", amount_kind: "loan_cash" };
  const loanAccount = {
    ...account(0),
    accountType: "installment",
    metadata: {
      ...account(0).metadata!,
      unsecuredLoanHighBalance: 6000,
      unsecuredLoanHighBalancePage: 2,
    },
  };
  const input = { ...report, tradelines: [loanAccount, account(3000)] };
  it("uses explicit historical loan high balance, never revolving amounts as loan principal", () => {
    expect(reportPlanningRange(input, loan, now, false)).toMatchObject({
      min: 6000,
      max: 6000,
    });
    expect(
      reportPlanningRange({ ...report, tradelines: [account(3000)] }, loan, now, false),
    ).toBeNull();
  });
  it("keeps undocumented business estimates unavailable", () => {
    expect(
      reportPlanningRange(input, { ...loan, product_type: "business_loan" }, now, false),
    ).toBeNull();
  });
  it("clips documented personal-credit business scenarios to product bounds", () => {
    const product = {
      ...loan,
      id: "9f1a6690-4a9c-419f-8cc6-24765690f6d0",
      product_type: "business_loan",
    };
    const note = {
      id: "synthetic-guarantor",
      product_id: product.id,
      review_status: "kept_as_note",
      evidence_status: "primary_source_pending_owner",
      representable: false,
      seed_key: "bofa-term-typical-fico",
      criterion: "Personal FICO above 700 is typically required.",
      scope: "Synthetic test of stored reference",
      source_title: "Synthetic",
      source_url: "https://business.bankofamerica.com/en/business-loans/unsecured-loan",
      source_locator: null,
      version_label: null,
      stale_after_days: 180,
      verified_on: "2026-11-01",
      effective_date: null,
      not_enforced_reason: null,
      rule_key: null,
      threshold: null,
      bureau: null,
      score_model: null,
      lookback_months: null,
    } satisfies StoredResearchCandidate;
    expect(reportPlanningRange(input, product, now, false, [note])).toMatchObject({
      min: 6000,
      max: 6000,
      basis: expect.stringContaining("Conditional personal-credit proxy"),
    });
    expect(
      reportPlanningRange(input, product, now, false, [{ ...note, product_id: card.id }]),
    ).toBeNull();
  });
});

describe("community research is contextual only", () => {
  it("displays exact-product observations without changing screening or funding", () => {
    const note: StoredResearchCandidate = {
      id: "synthetic-community",
      product_id: card.id,
      review_status: "pending",
      evidence_status: "secondary_source_pending_owner",
      representable: false,
      seed_key: "dp-synthetic",
      criterion: "Reported approval with collections; not an issuer requirement.",
      scope: "Synthetic",
      source_title: "Synthetic forum post",
      source_url: "https://example.com/observation",
      source_locator: null,
      version_label: "community_first_person_v1",
      stale_after_days: 180,
      verified_on: "2026-12-08",
      effective_date: "2026-12-01",
      not_enforced_reason: "Community observation only",
      rule_key: null,
      threshold: null,
      bureau: null,
      score_model: null,
      lookback_months: null,
    };
    const other = { ...card, id: "other-product", name: "Other card" };
    const products = [other, card];
    const baseline = quickReportRecommendations(report, products, [], [], now);
    const withNotes = quickReportRecommendations(report, products, [], [note], now);
    expect(withNotes.rows.map((row) => row.product.id)).toEqual(
      baseline.rows.map((row) => row.product.id),
    );
    for (const row of withNotes.rows) {
      const original = baseline.rows.find((item) => item.product.id === row.product.id)!;
      expect(row.tier).toBe(original.tier);
      expect(row.planningRange).toEqual(original.planningRange);
      expect(row.communityObservations).toHaveLength(row.product.id === card.id ? 1 : 0);
    }
    const reviewed = quickReportRecommendations(
      report,
      products,
      [],
      [{ ...note, review_status: "kept_as_note" }],
      now,
    );
    expect(reviewed.rows.map((row) => row.tier)).toEqual(baseline.rows.map((row) => row.tier));
  });
});

describe("approved guarantee planning context", () => {
  it("uses only current, exact-product approved guarantee evidence corroborated by a rule", () => {
    const product = { ...card, product_type: "business_credit_card" };
    const input = { ...report, tradelines: [account(3000)] };
    const note: StoredResearchCandidate = {
      id: "synthetic-guarantee",
      product_id: product.id,
      review_status: "approved_active",
      evidence_status: "primary_source_pending_owner",
      representable: true,
      seed_key: "synthetic-guarantee",
      criterion: "Personal guarantee is required.",
      scope: "Synthetic",
      source_title: "Synthetic issuer",
      source_url: "https://example.com/guarantee",
      source_locator: null,
      version_label: null,
      stale_after_days: 180,
      verified_on: "2026-11-01",
      effective_date: null,
      not_enforced_reason: null,
      rule_key: "requires_personal_guarantee",
      threshold: 1,
      bureau: null,
      score_model: null,
      lookback_months: null,
    };
    const rule = {
      id: "synthetic-rule",
      product_id: product.id,
      rule_key: "requires_personal_guarantee",
      threshold: 1,
      bureau: null,
      score_model: null,
      lookback_months: null,
      source_tier: "verified_primary" as const,
      source_title: note.source_title,
      source_url: note.source_url,
      verified_on: note.verified_on,
      stale_after_days: 180,
    };
    const range = (rules: (typeof rule)[], notes: StoredResearchCandidate[]) =>
      quickReportRecommendations(input, [product], rules, notes, now).rows[0]?.planningRange;
    expect(range([rule], [note])).toMatchObject({ min: 3000, max: 3000 });
    expect(range([], [note])).toBeNull();
    expect(range([rule], [{ ...note, product_id: "other" }])).toBeNull();
    expect(range([rule], [{ ...note, verified_on: "2025-11-01" }])).toBeNull();
    expect(range([rule], [{ ...note, review_status: "pending" }])).toBeNull();
  });
});

describe("explicit upload-only individual scenario", () => {
  it("evaluates individual rules without assigning an actual application mode", () => {
    const individual: Rule = {
      id: "synthetic-individual",
      product_id: card.id,
      rule_key: "min_score",
      bureau: "transunion",
      score_model: "FICO 8",
      threshold: 700,
      lookback_months: null,
      application_mode: "individual",
      source_tier: "verified_primary",
      source_title: "Synthetic source",
      source_url: "https://example.com/terms",
      verified_on: "2026-11-01",
      stale_after_days: 90,
    };
    const joint: Rule = {
      ...individual,
      id: "synthetic-joint",
      application_mode: "joint",
      threshold: 800,
    };
    const rules = [individual, joint];
    const neutral = quickReportRecommendations(report, [card], rules, [], now);
    const hypothetical = quickReportRecommendations(report, [card], rules, [], now, "individual");
    expect(neutral.rows[0]?.tier).toBe(2);
    expect(hypothetical.rows[0]?.tier).toBe(0);
    expect(hypothetical.rows[0]?.conditions).toHaveLength(1);
    expect(hypothetical.rows[0]?.conditions[0]?.outcome).toBe("pass");
    expect(hypothetical.facts.applicationMode).toBe("unknown");
    expect(hypothetical.facts.answers).toEqual({});
  });
});

describe("consistent upload-only credit evidence ranking", () => {
  const score: Rule = {
    id: "synthetic-score",
    product_id: card.id,
    rule_key: "min_score",
    bureau: "transunion",
    score_model: "FICO 8",
    threshold: 700,
    lookback_months: null,
    source_tier: "verified_primary",
    source_title: "Synthetic source",
    source_url: "https://example.com/terms",
    verified_on: "2026-11-01",
    stale_after_days: 90,
  };

  it("keeps partially established credit criteria conditional without treating them as failures", () => {
    const unknown: Rule = { ...score, id: "synthetic-experian", bureau: "experian" };
    const collections: Rule = {
      ...score,
      id: "synthetic-collection-count",
      rule_key: "max_collections",
      score_model: null,
      threshold: 1,
    };
    const row = quickReportRecommendations(report, [card], [score, unknown, collections], [], now)
      .rows[0];
    expect(row?.core.met).toContain("Collections");
    expect(row?.core.partial).toContain("Credit score");
    expect(row?.tier).toBe(2);
    expect(row?.failures).toBe(0);
  });

  it("does not promote conflicting reviewed guidance even when a verified comparison passes", () => {
    const note: StoredResearchCandidate = {
      id: "synthetic-conflict",
      product_id: card.id,
      review_status: "kept_as_note",
      evidence_status: "primary_source_pending_owner",
      representable: false,
      seed_key: "synthetic-score-floor",
      criterion: "FICO score at least 760.",
      scope: "Synthetic",
      source_title: "Synthetic lender source",
      source_url: "https://example.com/reference",
      source_locator: null,
      version_label: null,
      stale_after_days: 180,
      verified_on: "2026-11-01",
      effective_date: null,
      not_enforced_reason: null,
      rule_key: "min_score",
      threshold: 760,
      bureau: null,
      score_model: null,
      lookback_months: null,
    };
    const row = quickReportRecommendations(report, [card], [score], [note], now).rows[0];
    expect(row?.core.met).toContain("Credit score");
    expect(row?.referenceConflict).toBe(true);
    expect(row?.tier).toBe(2);
    expect(row?.failures).toBe(0);
  });
});

describe("stored preparation integration in the upload preview", () => {
  it("uses exact product and source versions without changing ranking or funding", () => {
    const entry = PREPARATION_NOTES.find((note) => note.seed === "bestegg-2026-02-prequal-stage")!;
    const product = { ...card, id: entry.product, product_type: "personal_loan" };
    const note: StoredResearchCandidate = {
      id: "synthetic-preparation",
      product_id: entry.product,
      review_status: "pending",
      evidence_status: "primary_source_pending_owner",
      representable: false,
      seed_key: entry.seed,
      criterion: "Synthetic retained preparation criterion",
      scope: "Synthetic",
      source_title: "Synthetic source",
      source_url: entry.source,
      source_locator: null,
      version_label: entry.version,
      stale_after_days: 90,
      verified_on: "2026-11-30",
      effective_date: null,
      not_enforced_reason: null,
      rule_key: null,
      threshold: null,
      bureau: null,
      score_model: null,
      lookback_months: null,
    };
    const baseline = quickReportRecommendations(report, [product], [], [], now).rows[0];
    const row = quickReportRecommendations(report, [product], [], [note], now).rows[0];
    expect(row?.preparationPlan).toMatchObject([{ status: "available", action: entry.action }]);
    expect(row?.tier).toBe(baseline?.tier);
    expect(row?.planningRange).toEqual(baseline?.planningRange);
    const changed = { ...note, version_label: "new-version" };
    expect(
      quickReportRecommendations(report, [product], [], [changed], now).rows[0]?.preparationPlan,
    ).toMatchObject([{ status: "review_due", reason: "version_changed" }]);
    expect(
      quickReportRecommendations(report, [{ ...product, id: "other" }], [], [note], now).rows[0]
        ?.preparationPlan,
    ).toEqual([]);
  });
});

describe("incomplete report individualized planning", () => {
  const incomplete: ParseResult = {
    ...report,
    tradelines: [
      { ...account(1200), needsReview: true, partialPlanningLimit: 1200 },
      { ...account(6000), needsReview: true, partialPlanningLimit: 6000 },
      { ...account(50000), needsReview: true },
    ],
    diagnostics: {
      layout: "ultra_4k_3b",
      accountBlocks: 3,
      inquiryEntries: 0,
      inquiriesReconciled: true,
      paymentCells: 0,
      paymentCellsClassified: 0,
      geometryRetry: "agreement",
      accountPopulation: [
        { bureau: "transunion", printedTotal: 4, observedTotal: 3, mismatch: true },
      ],
    },
  };
  it("shows a partial observed revolving range without verifying account population", () => {
    const range = reportPlanningRange(incomplete, card, now, false);
    expect(range).toMatchObject({ min: 1200, max: 6000 });
    expect(range?.basis).toContain("Partial report");
    expect(
      quickReportRecommendations(incomplete, [card], [], [], now).rows[0]?.planningRange,
    ).toEqual(range);
  });
  it("does not use partial limits for cash loans, geometry conflicts, or unresolved geometry", () => {
    expect(
      reportPlanningRange(
        incomplete,
        { ...card, product_type: "personal_loan", amount_kind: "loan_cash" },
        now,
        false,
      ),
    ).toBeNull();
    expect(
      reportPlanningRange(
        { ...incomplete, diagnostics: { ...incomplete.diagnostics!, geometryRetry: "conflict" } },
        card,
        now,
        false,
      ),
    ).toBeNull();
    expect(
      reportPlanningRange(
        { ...incomplete, diagnostics: { ...incomplete.diagnostics!, geometryRetry: "not_needed" } },
        card,
        now,
        false,
      ),
    ).toBeNull();
    expect(reportPlanningRange(incomplete, card, now, true)).toBeNull();
  });
});

describe("representative distinct-account funding ranges", () => {
  it("uses nearest-rank quartiles without weighting repeated bureau readings", () => {
    const unique = [100, 500, 2000, 4000, 6000, 8000, 10000, 25000].map(account);
    const input = {
      ...report,
      tradelines: [
        ...unique,
        ...unique.map((line) => ({ ...line, bureau: "equifax" as const })),
        { ...unique[7]!, bureau: "experian" as const, creditLimit: 30000 },
      ],
    };
    const product = { ...card, published_min_amount: null, published_max_amount: null };
    expect(reportPlanningRange(input, product, now, false)).toMatchObject({
      min: 500,
      max: 8000,
      observationCount: 8,
      historicalMin: 100,
      historicalMax: 25000,
    });
  });
  it("preserves the observed range for a small sample", () => {
    const input = { ...report, tradelines: [account(2000), account(7000)] };
    expect(reportPlanningRange(input, card, now, false)).toMatchObject({
      min: 2000,
      max: 7000,
      observationCount: 2,
    });
  });
});

describe("offer-dependent product funding safeguards", () => {
  const quickCash = {
    ...card,
    id: "daf0645a-23c0-40eb-98dd-27ca3be363ae",
    name: "AmeriCU Quick Cash",
    product_type: "personal_loan",
    amount_kind: "loan_cash",
    published_min_amount: 300,
    published_max_amount: 2000,
    official_url: "https://www.americu.org/quickcash/",
  };
  const loanAccount = {
    ...account(0),
    accountType: "installment" as const,
    metadata: {
      ...account(0).metadata!,
      unsecuredLoanHighBalance: 1500,
      unsecuredLoanHighBalancePage: 2,
    },
  };
  const input = { ...report, tradelines: [loanAccount, account(3000)] };

  it("retains Quick Cash catalog bounds but suppresses historical loan analogs", () => {
    const conventional = { ...quickCash, id: "synthetic-other-loan" };
    expect(reportPlanningRange(input, conventional, now, false)).toMatchObject({
      min: 1500,
      max: 1500,
    });
    const row = quickReportRecommendations(input, [quickCash], [], [], now).rows[0];
    expect(row?.planningRange).toBeNull();
    expect(row?.funding.catalogBounds).toMatchObject({ min: 300, max: 2000 });
    expect(row?.funding.approvalProbability).toBeNull();
    expect(row?.funding.suggestedLoanRequest).toBeNull();
  });

  it("never treats My Chase Loan as newly available cash or credit", () => {
    const chase = {
      ...card,
      id: "136335d3-b978-4a6a-ac59-b06fa6c16117",
      name: "Chase My Chase Loan",
      product_type: "credit_card_feature",
      amount_kind: "available_credit",
      published_min_amount: 500,
      published_max_amount: null,
      official_url: "https://www.chase.com/personal/credit-cards/mychaseloan",
    };
    expect(reportPlanningRange(input, chase, now, false)).toBeNull();
    const row = quickReportRecommendations(input, [chase], [], [], now).rows[0];
    expect(row?.planningRange).toBeNull();
    expect(row?.funding.catalogBounds).toBeNull();
    expect(row?.funding.approvalProbability).toBeNull();
    expect(row?.funding.estimatedCreditLimit).toBeNull();
    expect(row?.funding.suggestedLoanRequest).toBeNull();
  });
});

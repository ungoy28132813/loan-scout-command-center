import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { loadReportOnlyScreening } from "./load-report-only-screening";
import { parseCoordinates, type PosItem } from "./credit-report-parser/coordinates";
import { coordinateToParseResult } from "./credit-report-parser/smartcredit-adapter";
import {
  estimateHistoricalCohort,
  type HistoricalObservation,
} from "./historical-cohort-estimator";
import type { AggregateModelRelease } from "./aggregate-estimation-release";
import { reportAggregateScope } from "./report-estimation-integration";
import { reportCreditProfile } from "./report-credit-profile";
import { triMergeFacts } from "./report-only-screening";
import { evaluateRule, type Rule } from "./match-engine";
import type { FactField } from "./report-facts";

const mocks = vi.hoisted(() => ({
  from: vi.fn(),
  rpc: vi.fn(),
  research: vi.fn(),
  models: [] as AggregateModelRelease[],
}));
vi.mock("./released-estimation-models", () => ({ releasedEstimationModels: mocks.models }));
vi.mock("@/integrations/supabase/client", () => ({
  supabase: { from: mocks.from, rpc: mocks.rpc },
}));
vi.mock("./pending-research", () => ({ loadPendingResearchReview: mocks.research }));

const report = {
  id: "synthetic-report",
  report_type: "tri_merge",
  report_date: "2025-01-01",
  created_at: "2025-01-01",
  extraction_status: "verified",
};
const field = {
  report_id: report.id,
  bureau: "transunion",
  field_key: "score",
  score_model: "FICO 8",
  value: 700,
  needs_review: false,
  status: "verified",
  confidence: "high",
};

function mockReads(
  secondFields: unknown[] = [field],
  products: unknown[] = [],
  rules: unknown[] = [],
  firstFields: unknown[] = [field],
  selectedReport = report,
) {
  const tables = new Map<string, unknown[][]>([
    ["credit_reports", [[selectedReport], [selectedReport]]],
    ["report_fields", [firstFields, secondFields]],
    ["lender_products", [products, products]],
    ["lender_rules", [rules, rules]],
  ]);
  mocks.from.mockImplementation((table: string) => {
    const data = tables.get(table)?.shift();
    if (!data) throw new Error("Unexpected database read");
    const result = Promise.resolve({ data, count: data.length, error: null });
    const query = {
      select: () => query,
      eq: () => query,
      then: result.then.bind(result),
    };
    return query;
  });
  mocks.rpc.mockResolvedValue({ data: null, error: null });
  mocks.research.mockResolvedValue([]);
}

beforeEach(() => {
  vi.resetAllMocks();
  mocks.models.length = 0;
});
afterEach(() => vi.useRealTimers());

describe("report-only evidence recheck integration", () => {
  it("returns the verified profile when both independent reads agree", async () => {
    mockReads();
    const result = await loadReportOnlyScreening("synthetic-client");
    expect(result.creditProfile[0]?.scores).toEqual([{ model: "FICO 8", value: 700 }]);
    expect(mocks.from).toHaveBeenCalledTimes(8);
    expect(mocks.rpc).toHaveBeenCalledTimes(6);
    expect(mocks.research).toHaveBeenCalledWith(true);
  });

  it("returns live product estimation status and stored lender destination without fabricated numbers", async () => {
    vi.useFakeTimers({ toFake: ["Date"] });
    vi.setSystemTime(new Date("2026-11-30T12:00:00Z"));
    mockReads(
      [field],
      [
        {
          id: "synthetic-product",
          name: "Synthetic product",
          product_type: "personal_loan",
          amount_kind: "loan_cash",
          research_status: "verified",
          channel_scope: "synthetic-channel",
          application_url: "https://example.com/apply",
          application_url_verified_on: "2025-01-01",
        },
      ],
    );
    const currentNote = {
      id: "synthetic-note",
      product_id: "synthetic-product",
      review_status: "kept_as_note",
      evidence_status: "primary_source_pending_owner",
      representable: false,
      rule_key: "min_score",
      threshold: 620,
      verified_on: "2026-11-16",
      effective_date: null,
      stale_after_days: 90,
      criterion: "FICO score of 620 or higher (FICO version not disclosed)",
      bureau: null,
      score_model: null,
      lookback_months: null,
    };
    mocks.research.mockResolvedValue([
      currentNote,
      { ...currentNote, id: "stale-note", verified_on: "2026-01-01" },
      { ...currentNote, id: "future-note", effective_date: "2026-12-01" },
    ]);
    const result = await loadReportOnlyScreening("synthetic-client");
    expect(result.rows[0]?.storedResearchCount).toBe(3);
    expect(result.rows[0]?.researchReviewDue).toBe(2);
    expect(result.rows[0]?.researchSnapshotDate).toBe("2026-11-30T12:00:00.000Z");
    expect(result.rows[0]?.activeRuleCount).toBe(0);
    expect(result.rows[0]?.storedReferences).toHaveLength(1);
    expect(result.individualScenario[0]?.storedReferences).toHaveLength(1);
    expect(result.rows[0]?.storedReferences).toMatchObject([
      {
        id: "synthetic-note",
        threshold: 620,
        readings: [{ bureau: "transunion", label: "FICO 8", value: 700 }],
      },
    ]);
    expect(result.rows[0]?.pending).toBe(0);
    expect(result.rows[0]?.compatibility.met).toEqual([]);
    expect(result.rows[0]?.estimation).toMatchObject({
      status: "scope_unavailable",
      approvalProbability: null,
      estimatedLoanAmount: null,
      estimatedCreditLimit: null,
    });
    expect(result.individualScenario[0]?.product.application_url).toBe("https://example.com/apply");
  });

  it("does not return a recommendation after a verified credit field changes", async () => {
    mockReads([{ ...field, value: 710 }]);
    await expect(loadReportOnlyScreening("synthetic-client")).rejects.toThrow("evidence changed");
  });
});

describe("synthetic extraction-to-estimate workflow", () => {
  it("loads a scoped model for parsed report readings and withholds an incompatible funding kind", async () => {
    vi.useFakeTimers({ toFake: ["Date"] });
    const now = new Date("2026-11-29T12:00:00Z");
    vi.setSystemTime(now);
    const item = (str: string, x: number, y: number): PosItem => ({
      str,
      x,
      y,
      w: Math.max(5, str.length * 5),
    });
    const row = (y: number, entries: [string, number][]) =>
      entries.map(([str, x]) => item(str, x, y));
    const headers = (y: number) =>
      row(y, [
        ["TransUnion", 220],
        ["Experian", 350],
        ["Equifax", 480],
      ]);
    const parsed = coordinateToParseResult(
      parseCoordinates([
        {
          page: 1,
          width: 612,
          height: 792,
          items: [
            item("SmartCredit Classic 3B Report", 40, 790),
            item("Credit Scores", 40, 740),
            ...headers(720),
            ...row(700, [
              ["701", 220],
              ["702", 350],
              ["703", 480],
            ]),
            item("VantageScore 3.0", 40, 680),
            item("Personal Information", 40, 660),
            ...headers(640),
            ...row(600, [
              ["Credit Report Date", 40],
              ["11/28/2026", 220],
              ["11/28/2026", 350],
              ["11/28/2026", 480],
            ]),
            item("Summary", 40, 570),
            ...headers(550),
            ...row(530, [
              ["Collections", 40],
              ["0", 220],
              ["1", 350],
              ["0", 480],
            ]),
          ],
        },
      ]),
      { pageCount: 1 },
    );
    expect(parsed.scores).toHaveLength(3);
    expect(parsed.reportDate).toBe("2026-11-28");
    const selectedReport = { ...report, report_date: parsed.reportDate! };
    // Simulate explicit staff acceptance of the synthetic, unflagged readings only.
    // No actual report is uploaded or automatically verified by this test.
    const fields: FactField[] = [
      ...parsed.scores.map((score) => ({
        report_id: report.id,
        bureau: score.bureau,
        field_key: "score",
        score_model: score.model,
        value: score.value,
        needs_review: score.needsReview,
        confidence: score.confidence,
        status: score.needsReview ? "unverified" : "verified",
      })),
      ...parsed.fields.map((reading) => ({
        report_id: report.id,
        bureau: reading.bureau,
        field_key: reading.key,
        score_model: null,
        value: reading.value,
        needs_review: reading.needsReview,
        confidence: reading.confidence,
        status: reading.needsReview ? "unverified" : "verified",
      })),
    ];
    const product = {
      id: "synthetic-card",
      name: "Synthetic card",
      product_type: "credit_card",
      research_status: "verified",
      amount_kind: "credit_limit",
      channel_scope: "synthetic-channel",
      published_min_amount: null,
      published_max_amount: null,
      official_url: null,
      source_verified_on: null,
    };
    const wrongKind = { ...product, id: "synthetic-wrong-kind", amount_kind: "loan_cash" };
    const rule: Rule = {
      id: "synthetic-score-rule",
      product_id: product.id,
      rule_key: "min_score",
      bureau: "transunion",
      score_model: "VantageScore 3.0",
      lookback_months: null,
      threshold: 650,
      source_tier: "verified_primary",
      source_title: "Synthetic source",
      source_url: "https://example.com",
      verified_on: "2026-11-01",
      stale_after_days: 90,
    };
    const wrongRule: Rule = {
      ...rule,
      id: "synthetic-wrong-rule",
      product_id: wrongKind.id,
    };
    const facts = {
      ...triMergeFacts(selectedReport, fields, {}, now),
      applicationMode: "individual" as const,
    };
    const profile = reportCreditProfile(facts).map((entry) => ({
      ...entry,
      characteristics: null,
    }));
    for (const [candidate, policy] of [
      [product, rule],
      [wrongKind, wrongRule],
    ] as const) {
      const scope = reportAggregateScope(
        candidate,
        [policy],
        profile,
        "individual",
        [evaluateRule(policy, facts, now)],
        now,
      );
      expect(scope).not.toBeNull();
      const observations: HistoricalObservation[] = Array.from({ length: 150 }, (_, index) => {
        const later = index >= 100;
        const approved = index % 5 < 3;
        return {
          ...scope!,
          observationId: `synthetic-observation-${index}`,
          applicantKey: `synthetic-applicant-${index}`,
          snapshotAt: later ? "2026-07-01T00:00:00.000Z" : "2026-01-01T00:00:00.000Z",
          submittedAt: later ? "2026-07-02T00:00:00.000Z" : "2026-01-02T00:00:00.000Z",
          decidedAt: later ? "2026-07-03T00:00:00.000Z" : "2026-01-03T00:00:00.000Z",
          decision: approved ? "approved" : "denied",
          approvedAmount: approved ? 5000 : null,
        };
      });
      const fitted = estimateHistoricalCohort(
        observations,
        scope!,
        "2026-06-01T00:00:00.000Z",
        "2026-11-29T00:00:00.000Z",
      );
      mocks.models.push({
        scope: scope!,
        releaseId: `synthetic-test-${candidate.id}`,
        dataOrigin: "authorized_aggregate",
        reviewStatus: "released",
        reviewRef: "synthetic-test-only",
        evaluatedOn: "2026-11-29",
        reviewedOn: "2026-11-29",
        expiresOn: "2026-12-29",
        trainCount: fitted.trainCount,
        holdoutCount: fitted.holdoutCount,
        approval: fitted.approval!,
        funding: fitted.funding,
      });
    }
    mockReads(fields, [product, wrongKind], [rule, wrongRule], fields, selectedReport);
    const result = await loadReportOnlyScreening("synthetic-client");
    const card = result.individualScenario.find((entry) => entry.product.id === product.id);
    expect(card?.estimation).toMatchObject({
      status: "released_model",
      approvalProbability: 0.6,
      estimatedCreditLimit: { lower: 5000, median: 5000, upper: 5000 },
      estimatedLoanAmount: null,
    });
    expect(
      result.individualScenario.find((entry) => entry.product.id === wrongKind.id)?.estimation,
    ).toMatchObject({
      status: "scope_unavailable",
      approvalProbability: null,
      estimatedCreditLimit: null,
      estimatedLoanAmount: null,
    });
    expect(result.rows.every((entry) => entry.estimation.approvalProbability == null)).toBe(true);
  });
});

describe("attested population reconciliation in screening", () => {
  it("withholds inconsistent account counts and funding metrics while preserving other readings", async () => {
    const fields = [
      field,
      { ...field, field_key: "total_tradelines", score_model: null, value: 3 },
      { ...field, field_key: "open_tradelines", score_model: null, value: 1 },
      { ...field, bureau: "experian", field_key: "open_tradelines", score_model: null, value: 2 },
    ];
    mockReads(fields, [], [], fields);
    mocks.rpc.mockImplementation(async (_name: string, args: { _bureau: string }) => ({
      error: null,
      data:
        args._bureau === "transunion"
          ? {
              report_id: report.id,
              bureau: "transunion",
              report_date: report.report_date,
              eligible: true,
              confirmed: true,
              fingerprint: "a".repeat(64),
              total: 2,
              open: 2,
              owned_utilization_pct: 20,
              review_rows: ["a", "b"].map((id) => ({
                id,
                is_open: true,
                account_type: "revolving",
                ownership_status: "individual",
                balance: 200,
                credit_limit: 1000,
                opened_on: "2024-01-01",
                opened_page: 4,
              })),
            }
          : null,
    }));
    const result = await loadReportOnlyScreening("synthetic-client");
    const tu = result.creditProfile.find((row) => row.bureau === "transunion");
    expect(tu?.scores).toEqual([{ model: "FICO 8", value: 700 }]);
    expect(tu?.characteristics).toBeNull();
    expect(tu?.attestedOwnedUtilization).toBeNull();
    expect(tu?.summaries.find((row) => row.key === "open_tradelines")?.value).toBeNull();
    expect(tu?.summaries.find((row) => row.key === "total_tradelines")?.value).toBeNull();
    expect(
      result.creditProfile
        .find((row) => row.bureau === "experian")
        ?.summaries.find((row) => row.key === "open_tradelines")?.value,
    ).toBe(2);
    expect(result.warnings.join(" ")).toContain("disagree with the attested population");
  });
});

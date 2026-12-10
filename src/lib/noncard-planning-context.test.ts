import { describe, expect, it } from "vitest";
import { noncardPlanningContext } from "./noncard-planning-context";
import type { QuickProduct } from "./quick-report-recommendations";
import type { StoredResearchCandidate } from "./pending-research";

const now = new Date("2026-12-09T12:00:00Z");
const product = (id: string, type = "personal_loan"): QuickProduct => ({
  id,
  name: "Synthetic",
  product_type: type,
  research_status: null,
  lenders: null,
  amount_kind: type.endsWith("_loan") ? "loan_cash" : "credit_limit",
  published_min_amount: null,
  published_max_amount: null,
  official_url: null,
  source_verified_on: null,
});
const history = {
  min: 3000,
  max: 8000,
  planningTarget: 6000,
  historicalMin: 3000,
  historicalMax: 8000,
  observationCount: 2,
  publishedBoundsApplied: false,
  basis: "Synthetic",
};
const ameri = product("4f83773c-0064-468c-a89e-8281907f9975", "personal_line_of_credit");
const note = {
  product_id: ameri.id,
  seed_key: "americu-2026-personal-line-pricing",
  source_url: "https://www.americu.org/current-rates/",
  criterion:
    "Marketed unsecured personal line up to $5,000; terms depend on credit history and credit approval.",
  review_status: "kept_as_note",
  evidence_status: "primary_source_pending_owner",
  verified_on: "2026-11-29",
  effective_date: null,
  stale_after_days: 180,
} as StoredResearchCandidate;

describe("noncard funding context", () => {
  it("preserves historical CRA amounts as mixed-product context", () => {
    const row = product("fdc3a9d1-6443-4922-a33b-624f5353a6b2", "business_line_of_credit");
    const result = noncardPlanningContext(row, history, now, false);
    expect(result?.points).toHaveLength(2);
    expect(result?.points[0]?.amount).toBe(Math.round(5106091000 / 44540));
    expect(result?.businessProxy).toBe(true);
    expect(result?.estimatedFundingAmount).toBeNull();
  });

  it("uses NCUA balance per account without interpreting it as funded principal", () => {
    const row = product("cd46ee8c-b403-4ce6-a974-99279b5a385d");
    const result = noncardPlanningContext(row, null, now, false);
    expect(result?.points[0]).toMatchObject({
      kind: "mixed_outstanding_mean",
      amount: Math.round(1347589482 / 158121),
      count: 158121,
    });
    expect(result?.target).toBeNull();
    expect(result?.approvalProbability).toBeNull();
  });

  it("compares a history target to an exact retained cap only", () => {
    expect(noncardPlanningContext(ameri, history, now, false, [note])).toMatchObject({
      cap: { amount: 5000 },
      capComparison: "above",
    });
    expect(noncardPlanningContext(ameri, history, now, true, [note])?.capComparison).toBeNull();
    expect(noncardPlanningContext(ameri, history, now, false)?.cap).toBeNull();
    expect(
      noncardPlanningContext(ameri, history, new Date("2027-12-09"), false, [note])?.cap,
    ).toBeNull();
  });

  it("does not transfer data between products, amount kinds, cards or special offer channels", () => {
    expect(noncardPlanningContext(product(ameri.id), null, now, false)?.points).toHaveLength(0);
    expect(
      noncardPlanningContext(product("synthetic", "credit_card"), null, now, false),
    ).toBeNull();
    expect(
      noncardPlanningContext(product("daf0645a-23c0-40eb-98dd-27ca3be363ae"), null, now, false),
    ).toBeNull();
    expect(
      noncardPlanningContext({ ...ameri, amount_kind: "loan_cash" }, null, now, false),
    ).toBeNull();
  });
});

import { describe, expect, it } from "vitest";
import { cardPlanningContext } from "./card-planning-context";
import snapshot from "./research-context-snapshot.json";
import type { StoredResearchCandidate } from "./pending-research";

const now = new Date("2026-12-09T12:00:00Z");
const history = {
  min: 3000,
  max: 8000,
  planningTarget: 5000,
  historicalMin: 3000,
  historicalMax: 8000,
  observationCount: 2,
  publishedBoundsApplied: false,
  basis: "Synthetic history",
};
const card = (id: string, type = "credit_card") => ({
  id,
  product_type: type,
  amount_kind: "credit_limit",
});
const fnbo = card("3143314c-a041-4e08-a751-4234720f32d3", "business_credit_card");
const cap = {
  product_id: fnbo.id,
  seed_key: "fnbo-evergreen-business-offer-region-limit-20261130",
  source_url: "https://www.fnbo.com/small-business/credit-cards/evergreen",
  criterion:
    "Advertised card offer is channel-specific, location coverage may vary, and published maximum credit limit is $50,000.",
  review_status: "kept_as_note",
  evidence_status: "primary_source_pending_owner",
  verified_on: "2026-11-30",
  effective_date: null,
  stale_after_days: 180,
} as StoredResearchCandidate;

describe("card-specific numerical planning context", () => {
  it("compares applicant history to all market anchors without assigning a score band", () => {
    const result = cardPlanningContext(card("synthetic"), history, now, false);
    expect(result?.points.map((point) => [point.amount, point.comparison])).toEqual([
      [600, "above"],
      [2700, "above"],
      [7000, "below"],
    ]);
    expect(result?.estimatedCreditLimit).toBeNull();
    expect(result?.approvalProbability).toBeNull();
  });

  it("maps every catalog card, excluding personal market data from business products", () => {
    const cards = snapshot.products.filter((product) =>
      ["credit_card", "business_credit_card"].includes(product.type),
    );
    expect(cards).toHaveLength(22);
    for (const product of cards) {
      const context = cardPlanningContext(card(product.id, product.type), null, now, false);
      expect(context?.points.some((point) => point.kind === "market_median")).toBe(
        product.type === "credit_card",
      );
    }
  });

  it("keeps issuer existing limits separate from exact-card starting-limit observations", () => {
    const chase = card("6856d793-59f5-44a1-9c15-631bc512fa46");
    const context = cardPlanningContext(chase, history, now, false);
    expect(
      context?.points
        .filter((point) => point.kind === "reported_starting_limit")
        .map((p) => p.amount),
    ).toEqual([1000, 5000]);
    expect(context?.points.find((point) => point.kind === "existing_portfolio_mean")?.amount).toBe(
      16411,
    );
    expect(
      cardPlanningContext(card(chase.id, "business_credit_card"), null, now, false)?.points,
    ).toHaveLength(0);
  });

  it("preserves the two exact business card examples without consumer-market substitution", () => {
    const blue = card("398cc09d-c632-4344-bfbb-92ca6c115732", "business_credit_card");
    const navy = card("a3489c64-e3f8-4634-9e3c-beb97ac1bd90", "business_credit_card");
    expect(cardPlanningContext(blue, null, now, false)?.points.map((p) => p.amount)).toEqual([
      2000, 10000,
    ]);
    expect(cardPlanningContext(navy, null, now, false)?.points.map((p) => p.amount)).toEqual([
      15000,
    ]);
  });

  it("surfaces the archived FNBO cap only for the exact retained note, not as an offer", () => {
    expect(cardPlanningContext(fnbo, null, now, false, [cap])?.points).toMatchObject([
      { kind: "archived_cap", amount: 50000, comparison: null },
    ]);
    expect(cardPlanningContext(fnbo, null, now, false)?.points).toHaveLength(0);
    expect(
      cardPlanningContext(fnbo, null, now, false, [{ ...cap, product_id: "other" }])?.points,
    ).toHaveLength(0);
    expect(
      cardPlanningContext(fnbo, null, new Date("2027-12-09"), false, [cap])?.points,
    ).toHaveLength(0);
  });

  it("withholds applicant comparisons on conflicts and unsupported amount kinds", () => {
    expect(cardPlanningContext(card("synthetic"), history, now, true)?.target).toBeNull();
    expect(
      cardPlanningContext({ ...card("synthetic"), amount_kind: "unknown" }, history, now, false),
    ).toBeNull();
    expect(cardPlanningContext(card("synthetic", "personal_loan"), history, now, false)).toBeNull();
  });
});

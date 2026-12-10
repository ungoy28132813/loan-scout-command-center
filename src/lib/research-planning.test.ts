import { describe, expect, it } from "vitest";
import { researchPlanning } from "./research-planning";
import { communityResearch, communityResearchCount } from "./community-research";
import snapshot from "./research-context-snapshot.json";
import type { QuickProduct } from "./quick-report-recommendations";

const now = new Date("2026-12-09T12:00:00Z");
const product: QuickProduct = {
  id: "bd4f1265-001b-457a-b2e9-03838b7f0965",
  name: "Best Egg Personal Loan",
  product_type: "personal_loan",
  research_status: null,
  lenders: null,
  amount_kind: "loan_cash",
  published_min_amount: 2000,
  published_max_amount: 50000,
  official_url: "https://www.bestegg.com/",
  source_verified_on: "2026-12-01",
};
const history = {
  min: 8000,
  max: 15000,
  planningTarget: 12000,
  historicalMin: 8000,
  historicalMax: 15000,
  observationCount: 2,
  publishedBoundsApplied: true,
  basis: "Synthetic",
};

describe("research-first funding planning", () => {
  it("uses retained typical amounts without requiring prior applications", () => {
    expect(researchPlanning(product, null, now, false)).toMatchObject({
      basis: "reported_typical",
      range: { min: 10000, max: 20000 },
      individualized: false,
      approvalProbability: null,
    });
  });
  it("compares a report history to a scoped benchmark without inventing an offer", () => {
    expect(researchPlanning(product, history, now, false)).toMatchObject({
      basis: "historical_and_typical",
      range: { min: 10000, max: 15000 },
      individualized: true,
      approvalProbability: null,
    });
    expect(researchPlanning(product, { ...history, max: 9000 }, now, false).range).toBeNull();
    expect(researchPlanning(product, history, now, true).range).toBeNull();
  });
  it("keeps catalog ranges, business context and offer-only funding distinct", () => {
    expect(
      researchPlanning(
        { ...product, id: "synthetic", product_type: "business_loan" },
        null,
        now,
        false,
      ),
    ).toMatchObject({ basis: "published_bounds", individualized: false });
    expect(
      researchPlanning(
        { ...product, id: "daf0645a-23c0-40eb-98dd-27ca3be363ae" },
        history,
        now,
        false,
      ),
    ).toMatchObject({ basis: "offer_only", individualized: false, priority: 0 });
    expect(
      researchPlanning(
        {
          ...product,
          id: "136335d3-b978-4a6a-ac59-b06fa6c16117",
          product_type: "credit_card_feature",
          amount_kind: "available_credit",
        },
        null,
        now,
        false,
      ),
    ).toMatchObject({ basis: "offer_only", range: null, priority: 0 });
  });
  it("resolves every retained product without manufacturing amount evidence", () => {
    const results = snapshot.products.map((p) =>
      researchPlanning(
        {
          ...product,
          id: p.id,
          product_type: p.type,
          published_min_amount: null,
          published_max_amount: null,
        },
        null,
        now,
        false,
      ),
    );
    expect(results).toHaveLength(63);
    expect(results.every((r) => r.referenceCount > 0 && r.approvalProbability === null)).toBe(true);
    expect(results.filter((r) => r.basis === "reported_typical")).toHaveLength(4);
    expect(results.filter((r) => r.individualized)).toHaveLength(0);
  });
  it("retains all community events and only unambiguous product mappings", () => {
    expect(communityResearchCount).toBe(35);
    expect(communityResearch(null)).toHaveLength(25);
    expect(communityResearch("6856d793-59f5-44a1-9c15-631bc512fa46")).toHaveLength(7);
    expect(communityResearch("398cc09d-c632-4344-bfbb-92ca6c115732")).toHaveLength(3);
    expect(communityResearch("other")).toHaveLength(0);
  });
});

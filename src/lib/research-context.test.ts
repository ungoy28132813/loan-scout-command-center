import { describe, expect, it } from "vitest";
import snapshot from "./research-context-snapshot.json";
import {
  generalResearchContext,
  productResearchContext,
  researchContextSummary,
} from "./research-context";

describe("archived lender research", () => {
  it("resolves all exact catalog mappings and all 82 sources without orphan references", () => {
    expect(researchContextSummary).toMatchObject({ products: 63, sources: 82 });
    expect(new Set(snapshot.products.map((product) => product.id)).size).toBe(63);
    const ids = new Set(generalResearchContext().map((source) => source.id));
    for (const product of snapshot.products) {
      const result = productResearchContext({ id: product.id, product_type: product.type });
      expect(result?.sources.map((source) => source.id)).toEqual(product.refs);
      result?.sources.forEach((source) => ids.add(source.id));
    }
    expect(ids.size).toBe(82);
    expect(generalResearchContext()).toHaveLength(5);
  });

  it("does not transfer evidence between products or product types", () => {
    expect(productResearchContext({ id: "unknown", product_type: "personal_loan" })).toBeNull();
    expect(
      productResearchContext({
        id: "daf0645a-23c0-40eb-98dd-27ca3be363ae",
        product_type: "business_loan",
      }),
    ).toBeNull();
  });

  it("retains offer-only gaps and separates historical disbursement from estimates", () => {
    for (const product of snapshot.products.filter((row) => row.status === "not_established")) {
      const result = productResearchContext({ id: product.id, product_type: product.type });
      expect(result?.status).toBe("not_established");
      expect(result).not.toHaveProperty("approvalProbability");
      expect(result).not.toHaveProperty("predictiveAmountInterval");
    }
    expect(snapshot.products.filter((row) => row.status === "not_established")).toHaveLength(2);
  });
});

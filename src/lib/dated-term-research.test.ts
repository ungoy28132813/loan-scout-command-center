import { describe, expect, it } from "vitest";
import { DATED_TERM_LEADS, datedTermLead, validateResearchMetadata } from "./dated-term-research";

const now = new Date("2026-12-01T21:00:00Z");
const lead = DATED_TERM_LEADS[0]!;
const product = {
  id: lead.productId,
  official_url: "https://www.prosper.com/personal-loans",
  product_type: "personal_loan",
};
const metadata = {
  sourceUrl: lead.sourceUrl,
  officialUrl: product.official_url,
  tier: "official_primary",
  checked: lead.checkedOn,
  effective: "",
  version: lead.publication,
  termMin: "24",
  termMax: "72",
  termAsOf: lead.asOf,
  aprMin: "",
  aprMax: "",
  aprAsOf: "",
  min: "",
  max: "",
  now,
};

describe("dated term evidence", () => {
  it("keeps dated leads isolated to the exact product and source domain", () => {
    expect(datedTermLead(product, now)).toEqual(lead);
    expect(lead.options).toEqual([24, 36, 48, 60, 72]);
    expect(datedTermLead({ ...product, id: "synthetic-other" }, now)).toBeUndefined();
    expect(datedTermLead({ ...product, product_type: "business_loan" }, now)).toBeUndefined();
    expect(datedTermLead({ ...product, official_url: "https://example.com" }, now)).toBeUndefined();
    expect(datedTermLead(product, new Date("2027-01-10"))).toBeUndefined();
    expect(datedTermLead(product, new Date("2026-11-30"))).toBeUndefined();
  });

  it("allows dated complete term evidence without changing other fields", () => {
    expect(validateResearchMetadata(metadata)).toBeNull();
    expect(validateResearchMetadata({ ...metadata, termMin: "", termMax: "" })).toBeNull();
  });

  it("rejects incomplete ranges, invalid dates, reversed and fractional terms", () => {
    for (const patch of [
      { checked: "2026-12-02" },
      { checked: "2026-02-30" },
      { effective: "2026-12-02" },
      { termAsOf: "" },
      { termAsOf: "2026-01-01" },
      { version: "" },
      { termMin: "" },
      { termMax: "12" },
      { termMin: "24.5" },
      { termMin: "-1" },
      { termMax: "Infinity" },
      { aprMin: "6.99" },
      { aprMin: "6.99", aprMax: "35.99", aprAsOf: "" },
      { min: "2000" },
      { sourceUrl: "https://prosper.com.evil.example/" },
      { sourceUrl: "https://user:password@prosper.com/" },
    ]) {
      expect(validateResearchMetadata({ ...metadata, ...patch })).not.toBeNull();
    }
  });
});

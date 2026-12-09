import { describe, expect, it } from "vitest";
import { explicitModels, scoreFamilyDisclosure } from "./models";

describe("score disclosure provenance", () => {
  it("recognizes explicit version wording without guessing a version", () => {
    expect(explicitModels("VantageScore version 3.0")).toEqual(["VantageScore 3.0"]);
    expect(explicitModels("FICO Score version 8")).toEqual(["FICO 8"]);
    expect(explicitModels("VantageScore version 3.1")).toEqual([]);
  });
  it("preserves a family-only disclosure separately from the matching model", () => {
    const text =
      "The credit score provided here uses a proprietary credit model designed by VantageScore.";
    expect(scoreFamilyDisclosure([text])).toBe("VantageScore");
    expect(explicitModels(text)).toEqual([]);
    expect(scoreFamilyDisclosure(["Lenders may use FICO"])).toBeNull();
  });
});

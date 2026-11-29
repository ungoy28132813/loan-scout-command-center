import { describe, expect, it } from "vitest";
import { explicitModels, modelIn } from "./models";
import { parseCoordinates, type PosItem } from "./coordinates";

describe("exact score model disclosures", () => {
  it("recognizes registered symbols and keeps FICO 10T separate from FICO 10", () => {
    expect(modelIn("FICO® Score 8")).toEqual({ model: "FICO 8", vague: false });
    expect(explicitModels("FICO Score 10 T")).toEqual(["FICO 10T"]);
    expect(explicitModels("VantageScore® 3.0")).toEqual(["VantageScore 3.0"]);
  });

  it("does not coerce unsupported decimal versions to supported models", () => {
    for (const text of ["VantageScore 3.1", "VantageScore 4.01", "FICO 8.1"]) {
      expect(modelIn(text)).toEqual({ model: null, vague: true });
    }
  });

  it("rejects conflicting disclosures on the same line", () => {
    expect(modelIn("FICO 8 and FICO 9")).toEqual({ model: null, vague: true });
    expect(modelIn("VantageScore 3.0 / VantageScore 4.0")).toEqual({
      model: null,
      vague: true,
    });
  });

  function coordinateModel(lines: string[]) {
    const item = (str: string, x: number, y: number): PosItem => ({
      str,
      x,
      y,
      w: Math.max(5, str.length * 5),
    });
    return parseCoordinates([
      {
        page: 1,
        width: 612,
        height: 792,
        items: [
          item("Credit Scores", 40, 740),
          item("TransUnion", 220, 720),
          item("Experian", 350, 720),
          item("Equifax", 480, 720),
          item("701", 220, 700),
          item("702", 350, 700),
          item("703", 480, 700),
          ...lines.map((line, i) => item(line, 40, 680 - i * 20)),
          item("Personal Information", 40, 540),
          item("SmartCredit", 40, 520),
        ],
      },
    ]);
  }

  it("uses a shared exact disclosure but does not generalize a single bureau's model", () => {
    expect(coordinateModel(["VantageScore 3.0"]).scoreModel).toBe("VantageScore 3.0");
    expect(coordinateModel(["TransUnion FICO 8"]).scoreModel).toBeNull();
    expect(coordinateModel(["FICO 5"]).scoreModel).toBeNull();
  });

  it("rejects conflicting score-section disclosures and illustrative examples", () => {
    expect(coordinateModel(["VantageScore 3.0 / VantageScore 4.0"]).scoreModel).toBeNull();
    expect(coordinateModel(["Example FICO 8"]).scoreModel).toBeNull();
    expect(coordinateModel(["FICO 8", "FICO 9"]).scoreModel).toBeNull();
  });
});

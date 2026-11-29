import { describe, expect, it } from "vitest";
import { parseCoordinates, type PosPage } from "./coordinates";
import {
  auditLocations,
  compareCoordinateRetry,
  compareGolden,
  coordinateReadings,
  parseGoldenLabels,
  summarizeGoldenCorpus,
} from "./golden-audit";

function report() {
  const page: PosPage = {
    page: 1,
    width: 612,
    height: 792,
    items: [
      ["SmartCredit Classic 3B Report", 40, 790],
      ["Credit Scores", 40, 740],
      ["TransUnion", 220, 720],
      ["Experian", 350, 720],
      ["Equifax", 480, 720],
      ["701", 220, 700],
      ["702", 350, 700],
      ["703", 480, 700],
      ["VantageScore 3.0", 40, 680],
      ["Personal Information", 40, 660],
    ].map(([str, x, y]) => ({
      str: String(str),
      x: Number(x),
      y: Number(y),
      w: String(str).length * 5,
    })),
  };
  return parseCoordinates([page]);
}

describe("independent SmartCredit PDF golden audit", () => {
  it("penalizes mismatches, missing readings and unexpected readings", () => {
    expect(
      compareGolden(
        { a: 1, b: null, c: 3, d: 4 },
        { a: 1, b: null, c: 9, e: 5 },
      ),
    ).toEqual({
      matchedKnown: 1,
      matchedUnknown: 1,
      mismatches: 1,
      missing: 1,
      unexpected: 1,
      knownAccuracy: 0.25,
    });
  });

  it("does not inflate accuracy with agreed unknowns", () => {
    expect(compareGolden({ a: null }, { a: null }).knownAccuracy).toBeNull();
  });

  it("requires at least two distinct report runs and 1000 scored checks", () => {
    const readings = Object.fromEntries(Array.from({ length: 500 }, (_, i) => [String(i), i]));
    const row = compareGolden(readings, readings);
    expect(summarizeGoldenCorpus([row]).targetMet).toBe(false);
    expect(summarizeGoldenCorpus([row, row]).targetMet).toBe(true);
    expect(summarizeGoldenCorpus([row, compareGolden({ a: 1 }, {})]).targetMet).toBe(false);
  });

  it("validates independent label metadata and values", () => {
    const valid = {
      schemaVersion: 1,
      independentlyLabeled: true,
      pdfSha256: "a".repeat(64),
      readings: { "scores/transunion": 701 },
    };
    expect(parseGoldenLabels(valid)).toEqual(valid);
    expect(() => parseGoldenLabels({ ...valid, independentlyLabeled: false })).toThrow();
    expect(() => parseGoldenLabels({ ...valid, pdfSha256: "unknown" })).toThrow();
    expect(() => parseGoldenLabels({ ...valid, readings: { x: [] } })).toThrow();
    expect(() => parseGoldenLabels({ ...valid, readings: {} })).toThrow();
  });

  it("compares the second geometry read without substituting better-looking values", () => {
    const primary = report();
    const retry = report();
    expect(compareCoordinateRetry(primary, retry)).toBe("agreement");
    retry.scores.transunion = 799;
    expect(compareCoordinateRetry(primary, retry)).toBe("conflict");
    expect(primary.scores.transunion).toBe(701);
    retry.recognized = false;
    expect(compareCoordinateRetry(primary, retry)).toBe("conflict");
  });

  it("uses report-local bureau keys and returns source spans with no raw value", () => {
    const source = report();
    expect(coordinateReadings(source)["scores/transunion"]).toBe(701);
    expect(auditLocations(source)["scores/transunion"]).toEqual([
      { page: 1, x: 220, y: 700, width: 15 },
    ]);
    expect(JSON.stringify(auditLocations(source))).not.toContain("VantageScore");
  });
});

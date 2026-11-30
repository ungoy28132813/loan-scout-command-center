import { describe, expect, it } from "vitest";
import { aggregateReportFeatures } from "./report-aggregate-features";
import { reportCreditProfile } from "./report-credit-profile";

const profile = reportCreditProfile({
  scores: [
    { bureau: "transunion", model: "FICO 8", value: 701 },
    { bureau: "experian", model: "VantageScore 3.0", value: 721 },
    { bureau: "equifax", model: "FICO 9", value: 691 },
  ],
  bureau: {
    transunion: { inquiries_6mo: 0 },
    experian: { collections_count: 1 },
    equifax: { utilization_pct: 32.1 },
  },
  answers: {},
  criticalWarnings: [],
}).map((row) => ({ ...row, characteristics: null }));

const key = (rows: Parameters<typeof aggregateReportFeatures>[0]) =>
  JSON.stringify(aggregateReportFeatures(rows));

describe("full tri-merge aggregate model features", () => {
  it("is order-independent and groups nearby values without leaking raw readings", () => {
    expect(key([...profile].reverse())).toBe(key(profile));
    const nearby = profile.map((row) =>
      row.bureau === "transunion" ? { ...row, scores: [{ model: "FICO 8", value: 710 }] } : row,
    );
    expect(key(nearby)).toBe(key(profile));
    expect(key(profile)).not.toContain("701");
    expect(key(profile)).not.toContain("32.1");
  });

  it("keeps missing adverse counts distinct from zero and nonzero counts", () => {
    const zero = profile.map((row) =>
      row.bureau === "experian"
        ? {
            ...row,
            summaries: row.summaries.map((field) =>
              field.key === "collections_count" ? { ...field, value: 0 } : field,
            ),
          }
        : row,
    );
    const missing = zero.map((row) =>
      row.bureau === "experian"
        ? {
            ...row,
            summaries: row.summaries.map((field) =>
              field.key === "collections_count" ? { ...field, value: null } : field,
            ),
          }
        : row,
    );
    expect(key(zero)).not.toBe(key(profile));
    expect(key(missing)).not.toBe(key(zero));
  });

  it("keeps bureau and score model identity instead of blending scores", () => {
    const other = profile.map((row) =>
      row.bureau === "equifax" ? { ...row, scores: [{ model: "FICO 8", value: 691 }] } : row,
    );
    expect(key(other)).not.toBe(key(profile));
    const unknown = profile.map((row) =>
      row.bureau === "equifax" ? { ...row, scores: [{ model: "unrecognized", value: 691 }] } : row,
    );
    expect(key(unknown)).not.toBe(key(profile));
    expect(key(unknown)).not.toContain("unrecognized");
  });

  it("includes independently attested age, recent openings and coarse owned limit data", () => {
    const characteristics = {
      accountCount: 5,
      openAccountCount: 4,
      oldestMonths: 49,
      averageMonths: 25,
      newAccounts3mo: 0,
      newAccounts6mo: 1,
      newAccounts12mo: 2,
      newAccounts24mo: 3,
      ownedOpenRevolvingCount: 2,
      ownedRevolvingTotalLimit: 15731,
      ownedRevolvingHighestLimit: 9264,
      ownedRevolvingAverageLimit: 7865.5,
      ownedRevolvingBalance: 3124,
    };
    const withAge = profile.map((row) =>
      row.bureau === "transunion" ? { ...row, characteristics } : row,
    );
    expect(key(withAge)).not.toBe(key(profile));
    expect(key(withAge)).not.toContain("15731");
    expect(key(withAge)).not.toContain("9264");
    expect(
      key(
        withAge.map((row) =>
          row.characteristics
            ? { ...row, characteristics: { ...row.characteristics, oldestMonths: 97 } }
            : row,
        ),
      ),
    ).not.toBe(key(withAge));
  });
});

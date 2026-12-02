import { describe, expect, it } from "vitest";
import { reportCreditProfile } from "./report-credit-profile";
import { storedCreditReference, storedTypicalFicoReference } from "./stored-credit-reference";

const profile = reportCreditProfile({
  scores: [
    { bureau: "transunion", model: "FICO 8", value: 701 },
    { bureau: "experian", model: "VantageScore 3.0", value: 750 },
    { bureau: "equifax", model: "FICO 9", value: 690 },
  ],
  bureau: { transunion: { inquiries_6mo: 3 }, equifax: { inquiries_6mo: 0 } },
  answers: {},
  criticalWarnings: [],
});
const note = {
  rule_key: "min_score",
  threshold: "620",
  bureau: null,
  score_model: null,
  lookback_months: null,
  criterion: "FICO score of 620 or higher (FICO version not disclosed)",
  review_status: "kept_as_note",
  evidence_status: "primary_source_pending_owner",
  verified_on: "2026-11-16",
  effective_date: null,
  stale_after_days: 90,
};

const now = new Date("2026-11-30T12:00:00Z");

describe("stored credit research references", () => {
  it("shows actual FICO readings without treating a different score family as a substitute", () => {
    const result = storedCreditReference(note, profile, now);
    expect(result?.threshold).toBe(620);
    expect(result?.readings).toEqual([
      { bureau: "transunion", label: "FICO 8", value: 701 },
      { bureau: "equifax", label: "FICO 9", value: 690 },
    ]);
    expect(result?.limitation).toContain("unspecified");
    expect(result).not.toHaveProperty("outcome");
  });

  it("respects an exact model and bureau when the saved note supplies them", () => {
    expect(
      storedCreditReference({ ...note, bureau: "equifax", score_model: "FICO 8" }, profile, now)
        ?.readings,
    ).toEqual([]);
  });

  it("does not convert raw inquiry readings into deduplicated counts", () => {
    const result = storedCreditReference(
      {
        ...note,
        rule_key: "max_inquiries",
        threshold: "9",
        lookback_months: 6,
        criterion: "No more than 9 inquiries after duplicates are removed",
      },
      profile,
      now,
    );
    expect(result?.readings.map((reading) => reading.value)).toEqual([3, null, 0]);
    expect(result?.limitation).toContain("cannot establish");
    expect(result).not.toHaveProperty("outcome");
  });

  it("withholds expired, future, invalid and contradictory source references", () => {
    for (const patch of [
      { verified_on: "2026-01-01" },
      { verified_on: "2026-12-01" },
      { verified_on: "2026-11-31" },
      { effective_date: "2027-01-01" },
      { effective_date: "2026-11-31" },
      { stale_after_days: 0 },
      { threshold: "650" },
    ]) {
      expect(storedCreditReference({ ...note, ...patch }, profile, now)).toBeNull();
    }
  });

  it("rejects unsupported, secondary and malformed notes", () => {
    for (const patch of [
      { rule_key: "max_dti_pct" },
      { threshold: "620.5" },
      { threshold: -1 },
      { criterion: "Credit score required" },
      { evidence_status: "secondary_source_pending_owner" },
      { review_status: "approved_active" },
    ]) {
      expect(storedCreditReference({ ...note, ...patch }, profile, now)).toBeNull();
    }
    expect(storedCreditReference(note, undefined)).toBeNull();
  });
});

it("compares explicit Amex and Chase FICO references without inferring model or bureau", () => {
  for (const criterion of [
    "FICO score at least 660.",
    "Published minimum FICO score 660; higher thresholds may apply.",
  ]) {
    const candidate = { ...note, criterion, threshold: "660" };
    const reference = storedCreditReference(candidate, profile, now);
    expect(reference?.threshold).toBe(660);
    expect(reference?.ruleKey).toBe("min_score");
    expect(reference?.readings.map((reading) => reading.value)).toEqual([701, 690]);
    expect(reference).not.toHaveProperty("outcome");
    expect(storedCreditReference({ ...candidate, threshold: "650" }, profile, now)).toBeNull();
  }
  expect(
    storedCreditReference(
      { ...note, criterion: "FICO score of 780 for lowest rate", threshold: "780" },
      profile,
      now,
    ),
  ).toBeNull();
});

describe("product-bound typical score references", () => {
  const typical = {
    ...note,
    seed_key: "wf-businessline-typical-fico",
    product_id: "759d5708-4705-4494-97cb-0b847876e520",
    source_url: "https://www.wellsfargo.com/biz/business-credit/lines-of-credit/",
    rule_key: null,
    threshold: null,
    criterion: "Guarantors typically have a FICO score of at least 680.",
  };

  it("recovers the retained Wells Fargo note without applying an eligibility outcome", () => {
    const reference = storedTypicalFicoReference(typical, profile, now);
    expect(reference?.threshold).toBe(680);
    expect(reference?.comparison).toBe("gte");
    expect(reference?.readings.map((reading) => reading.value)).toEqual([701, 690]);
    expect(reference).not.toHaveProperty("outcome");
  });

  it("preserves above 700 rather than at least 700", () => {
    const reference = storedTypicalFicoReference(
      {
        ...typical,
        seed_key: "bofa-term-typical-fico",
        product_id: "9f1a6690-4a9c-419f-8cc6-24765690f6d0",
        source_url: "https://business.bankofamerica.com/en/business-loans/unsecured-loan",
        criterion: "Personal FICO above 700 is typically required.",
      },
      profile,
      now,
    );
    expect(reference?.comparison).toBe("gt");
    expect(reference?.threshold).toBe(700);
  });

  it("rejects wrong product, source, stale notes and pricing-only references", () => {
    for (const patch of [
      { product_id: "wrong-product" },
      { source_url: "https://example.com" },
      { verified_on: "2026-01-01" },
      { criterion: "FICO 680 for the lowest rate" },
      { threshold: 700 },
      { rule_key: "min_score" },
      { evidence_status: "secondary_source_pending_owner" },
    ]) {
      expect(storedTypicalFicoReference({ ...typical, ...patch }, profile, now)).toBeNull();
    }
  });
});

import { describe, expect, it } from "vitest";
import { sourceActivationBlock, type SourceCandidate } from "./source-review-integrity";

const now = new Date("2026-12-02T12:00:00Z");
const candidate = (overrides: Record<string, unknown> = {}): SourceCandidate =>
  ({
    id: "00000000-0000-4000-8000-000000000001",
    product_id: "00000000-0000-4000-8000-000000000002",
    review_status: "pending",
    evidence_status: "primary_source_pending_owner",
    representable: true,
    rule_key: "max_dti_pct",
    threshold: 50,
    bureau: null,
    scope: "Exact personal loan, individual borrower",
    criterion: "Debt-to-income ratio not greater than 50%",
    source_title: "Official lender prospectus",
    source_url: "https://www.sec.gov/Archives/edgar/data/example/prospectus.htm",
    verified_on: "2026-12-01",
    effective_date: null,
    stale_after_days: 180,
    ...overrides,
  }) as unknown as SourceCandidate;

describe("independent documented credit factors", () => {
  it("allows one exact DTI rule without any collection, charge-off, or other lender rule", () => {
    expect(sourceActivationBlock(candidate(), now)).toBeNull();
  });

  it("allows an independently documented collection or charge-off count for its exact bureau", () => {
    for (const rule_key of ["max_collections", "max_chargeoffs"]) {
      expect(sourceActivationBlock(candidate({ rule_key, threshold: 0, bureau: "transunion" }), now))
        .toBeNull();
      expect(sourceActivationBlock(candidate({ rule_key, threshold: 2, bureau: "experian" }), now))
        .toBeNull();
    }
  });

  it("does not invent a missing numeric threshold for the very rule being activated", () => {
    for (const rule_key of ["max_dti_pct", "max_collections", "max_chargeoffs"]) {
      expect(sourceActivationBlock(candidate({ rule_key, threshold: null }), now))
        .toMatch(/explicit published numeric threshold/);
    }
  });

  it("rejects invalid DTI percentages and non-integer derogatory counts", () => {
    expect(sourceActivationBlock(candidate({ threshold: -1 }), now)).toMatch(/between 0 and 100/);
    expect(sourceActivationBlock(candidate({ threshold: 101 }), now)).toMatch(/between 0 and 100/);
    expect(sourceActivationBlock(candidate({ rule_key: "max_collections", bureau: "equifax", threshold: 1.5 }), now))
      .toMatch(/nonnegative count/);
    expect(sourceActivationBlock(candidate({ rule_key: "max_chargeoffs", bureau: "equifax", threshold: -1 }), now))
      .toMatch(/nonnegative count/);
  });

  it("does not use unspecified bureau counts as an executable report rule", () => {
    expect(sourceActivationBlock(candidate({ rule_key: "max_collections", bureau: null, threshold: 0 }), now))
      .toMatch(/bureau/);
  });

  it("still requires primary evidence, precise scope, and current source metadata", () => {
    expect(sourceActivationBlock(candidate({ evidence_status: "secondary_source_pending_owner" }), now))
      .toMatch(/primary evidence/);
    expect(sourceActivationBlock(candidate({ scope: "" }), now))
      .toMatch(/criterion, scope/);
    expect(sourceActivationBlock(candidate({ verified_on: "2025-01-01" }), now))
      .toMatch(/review is due/);
  });
});

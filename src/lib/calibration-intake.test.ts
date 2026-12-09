import { describe, expect, it } from "vitest";
import { calibrationIntake } from "./calibration-intake";
import snapshot from "./research-context-snapshot.json";

const now = new Date("2026-12-09T12:00:00Z");
const app = {
  id: "app-a",
  client_id: "client-a",
  product_id: snapshot.products[0]!.id,
  status: "approved",
  status_date: "2026-01-01T12:00:00Z",
};
const evidence = {
  application_id: app.id,
  client_id: app.client_id,
  outcome_source: "lender_document",
  verification_status: "staff_verified",
  outcome_date: "2026-01-01",
  evidence_document_id: "doc-a",
  verified_at: "2026-01-02T12:00:00Z",
  verified_by: "reviewer-a",
  approved_amount: 5000,
};

describe("automatic calibration intake", () => {
  it("enrolls every current catalog product, including those without applications", () => {
    expect(calibrationIntake(snapshot.products, [], [], now).products).toHaveLength(63);
    expect(
      calibrationIntake([...snapshot.products, { id: "new" }], [], [], now).products,
    ).toHaveLength(64);
  });

  it("includes historical and newly tracked records without manual enrollment", () => {
    const pending = { ...app, id: "app-b", status: "pending" };
    const result = calibrationIntake(snapshot.products, [app, pending], [evidence], now);
    expect(result.totals).toEqual({
      enrolled: 2,
      preliminaryDecisions: 1,
      preliminaryAmounts: 1,
      awaitingEvidence: 1,
      trainingReady: 0,
    });
    expect(JSON.stringify(result)).not.toContain("client-a");
    expect(JSON.stringify(result)).not.toContain("app-a");
  });

  it("automatically reassesses evidence changes, but never treats self-reports as verified", () => {
    const input = [app];
    expect(calibrationIntake(snapshot.products, input, [], now).totals.awaitingEvidence).toBe(1);
    expect(
      calibrationIntake(
        snapshot.products,
        input,
        [{ ...evidence, outcome_source: "client_self_report" }],
        now,
      ).totals.preliminaryDecisions,
    ).toBe(0);
    expect(
      calibrationIntake(snapshot.products, input, [evidence], now).totals.preliminaryDecisions,
    ).toBe(1);
  });

  it("quarantines unmapped, conflicting and orphan evidence without inferring labels", () => {
    const unmapped = { ...app, product_id: "unknown" };
    expect(
      calibrationIntake(snapshot.products, [unmapped], [evidence], now).unmapped.enrolled,
    ).toBe(1);
    expect(
      calibrationIntake(snapshot.products, [app], [evidence, evidence], now).totals
        .preliminaryDecisions,
    ).toBe(0);
    expect(calibrationIntake(snapshot.products, [], [evidence], now).orphanOutcomes).toBe(1);
    expect(() => calibrationIntake(snapshot.products, [app, app], [], now)).toThrow();
  });
});

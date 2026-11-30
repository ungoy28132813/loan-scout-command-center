import { describe, expect, it } from "vitest";
import { outcomeLabelReadiness, validateOutcomeDraft } from "./prediction-outcome-evidence";

const now = new Date("2026-11-29T18:00:00Z");
const application = {
  id: "synthetic-app",
  client_id: "synthetic-client",
  product_id: "synthetic-product",
  status: "approved",
  status_date: "2026-11-28T12:00:00Z",
};
const evidence = {
  application_id: application.id,
  client_id: application.client_id,
  outcome_source: "lender_document",
  verification_status: "staff_verified",
  outcome_date: "2026-11-28",
  evidence_document_id: "synthetic-document",
  verified_at: "2026-11-29T12:00:00Z",
  verified_by: "synthetic-staff",
  approved_amount: 3000,
};

describe("prediction outcome evidence", () => {
  it("accepts preliminary label and amount evidence but never certifies training readiness", () => {
    expect(outcomeLabelReadiness(application, evidence, now)).toMatchObject({
      labelReady: true,
      amountReady: true,
      trainingReady: false,
      reasons: [],
    });
  });

  it.each([
    { outcome_date: null },
    { outcome_date: "2026-11-27" },
    { outcome_date: "2026-02-30" },
    { verification_status: "unverified" },
    { outcome_source: "client_self_report" },
    { evidence_document_id: null },
    { verified_at: "2026-11-27T12:00:00Z" },
    { verified_at: "2026-11-30T12:00:00Z" },
    { client_id: "other" },
  ])("rejects unusable decision evidence: %j", (patch) => {
    expect(outcomeLabelReadiness(application, { ...evidence, ...patch }, now).labelReady).toBe(
      false,
    );
  });

  it("distinguishes denial labels from approved amounts", () => {
    const denied = { ...application, status: "denied" };
    expect(outcomeLabelReadiness(denied, evidence, now).labelReady).toBe(false);
    expect(
      outcomeLabelReadiness(denied, { ...evidence, approved_amount: null }, now),
    ).toMatchObject({
      labelReady: true,
      amountReady: false,
    });
    expect(
      outcomeLabelReadiness(application, { ...evidence, approved_amount: 0 }, now),
    ).toMatchObject({
      labelReady: true,
      amountReady: false,
    });
  });

  it("rejects nonterminal decisions and missing product identities", () => {
    expect(
      outcomeLabelReadiness({ ...application, status: "pending" }, evidence, now).labelReady,
    ).toBe(false);
    expect(
      outcomeLabelReadiness({ ...application, product_id: null }, evidence, now).labelReady,
    ).toBe(false);
  });
});

describe("outcome form validation", () => {
  const valid = {
    savedStatus: "approved",
    editedStatus: "approved",
    verification: "staff_verified",
    source: "lender_document",
    date: "2026-11-28",
    amount: "3000",
    apr: "",
    term: "",
    now,
  };
  it("accepts an actual dated lender outcome", () => {
    expect(validateOutcomeDraft(valid)).toBeNull();
  });
  it.each([
    { date: "" },
    { date: "2026-11-30" },
    { source: "client_self_report" },
    { editedStatus: "denied" },
    { amount: "Infinity" },
    { amount: "0" },
    { term: "2.5" },
    { apr: "-1" },
    { savedStatus: "denied", editedStatus: "denied" },
    { savedStatus: "pending", editedStatus: "pending" },
  ])("blocks contradictory or malformed input: %j", (patch) => {
    expect(validateOutcomeDraft({ ...valid, ...patch })).not.toBeNull();
  });
});

import { describe, expect, it } from "vitest";
import {
  observedMetadataProfiles,
  type MetadataAccount,
  type MetadataReview,
  type MetadataReport,
} from "./verified-metadata-analysis";

const report: MetadataReport = {
  id: "report",
  client_id: "client",
  report_date: "2026-06-15",
  extraction_status: "verified",
};
const now = new Date("2026-11-29T12:00:00Z");
function account(id: string, overrides: Partial<MetadataAccount> = {}): MetadataAccount {
  return {
    id,
    report_id: "report",
    client_id: "client",
    bureau: "transunion",
    creditor: "SYNTHETIC " + id,
    account_ref_last4: "1111",
    account_type: "revolving",
    is_open: true,
    balance: 500,
    credit_limit: 1000,
    needs_review: false,
    ownership_status: "individual",
    opened_on: "2024-06-15",
    reported_on: "2026-06-01",
    ...overrides,
  };
}
function reviews(accounts: MetadataAccount[]): MetadataReview[] {
  return accounts.map((a) => ({
    id: a.id,
    report_id: a.report_id,
    client_id: a.client_id,
    report_date: "2026-06-15",
    reviewed_by: "synthetic-staff",
    reviewed_at: "2026-11-29T12:00:00Z",
  }));
}

describe("independently reviewed observed-account characteristics", () => {
  it("excludes closed, authorized and terminated accounts from owned revolving totals", () => {
    const rows = [
      account("a"),
      account("b", { is_open: false, balance: 0, credit_limit: 9000 }),
      account("c", { ownership_status: "authorized_user", balance: 0, credit_limit: 9000 }),
      account("d", { ownership_status: "terminated", balance: 0, credit_limit: 9000 }),
      account("e", {
        ownership_status: "joint",
        balance: 100,
        credit_limit: 1000,
        opened_on: "2026-03-15",
      }),
    ];
    const result = observedMetadataProfiles(report, rows, reviews(rows), now)[0];
    expect(result).toMatchObject({
      observed: 5,
      confirmed: 5,
      ownedBalance: 600,
      ownedLimit: 2000,
      ownedUtilization: 30,
      oldestMonths: 24,
      newAccounts3mo: 1,
      newAccounts6mo: 1,
      populationComplete: false,
    });
  });
  it("requires independent review even if ordinary report acceptance cleared all flags", () => {
    const rows = [account("a"), account("b")];
    const result = observedMetadataProfiles(report, rows, reviews(rows.slice(0, 1)), now)[0];
    expect(result).toMatchObject({
      confirmed: 1,
      allReviewed: false,
      ownedLimit: null,
      oldestMonths: null,
    });
  });
  it("rejects review from a different client or snapshot date", () => {
    const rows = [account("a")];
    expect(
      observedMetadataProfiles(report, rows, [{ ...reviews(rows)[0]!, client_id: "other" }], now)[0]
        ?.allReviewed,
    ).toBe(false);
    expect(
      observedMetadataProfiles(
        report,
        rows,
        [{ ...reviews(rows)[0]!, report_date: "2026-06-14" }],
        now,
      )[0]?.allReviewed,
    ).toBe(false);
  });
  it("does not add credit from missing or ambiguous identities", () => {
    const rows = [account("a"), account("b", { creditor: "SYNTHETIC a" })];
    expect(observedMetadataProfiles(report, rows, reviews(rows), now)[0]?.ownedLimit).toBeNull();
    const missing = [account("a", { account_ref_last4: null })];
    expect(
      observedMetadataProfiles(report, missing, reviews(missing), now)[0]?.ownedLimit,
    ).toBeNull();
  });
  it("keeps invalid or missing dates and zero credit limits unknown", () => {
    const rows = [account("a", { opened_on: "2026-02-30", credit_limit: 0 })];
    expect(observedMetadataProfiles(report, rows, reviews(rows), now)[0]).toMatchObject({
      ownedUtilization: null,
      oldestMonths: null,
    });
  });
  it("does not mix bureaus or accept an unverified snapshot", () => {
    const rows = [account("a"), account("b", { bureau: "experian", balance: 900 })];
    expect(observedMetadataProfiles(report, rows, reviews(rows), now)[0]?.ownedBalance).toBe(500);
    expect(
      observedMetadataProfiles(
        { ...report, extraction_status: "partial" },
        rows,
        reviews(rows),
        now,
      )[0]?.ownedBalance,
    ).toBeNull();
  });
});

describe("printed account population reconciliation", () => {
  const field = (field_key: string, value: number) => ({
    report_id: "report",
    bureau: "transunion",
    field_key,
    value,
    status: "verified",
    needs_review: false,
    confidence: "high",
    source_page: 2,
  });
  it("requires matching printed total and open counts plus confirmed identities", () => {
    const rows = [account("a"), account("b", { is_open: false })];
    const fields = [field("total_tradelines", 2), field("open_tradelines", 1)];
    expect(observedMetadataProfiles(report, rows, reviews(rows), now, fields)[0]).toMatchObject({
      countReconciled: true,
      printedTotal: 2,
      printedOpen: 1,
      observedOpen: 1,
      populationComplete: false,
    });
    expect(
      observedMetadataProfiles(report, rows, reviews(rows), now, [
        field("total_tradelines", 3),
        fields[1]!,
      ])[0]?.countReconciled,
    ).toBe(false);
  });
  it("does not treat duplicate or unverified summary readings as complete coverage", () => {
    const rows = [account("a")];
    const fields = [field("total_tradelines", 1), field("open_tradelines", 1)];
    expect(
      observedMetadataProfiles(report, rows, reviews(rows), now, [...fields, fields[0]!])[0]
        ?.printedTotal,
    ).toBeNull();
    expect(
      observedMetadataProfiles(report, rows, reviews(rows), now, [
        fields[0]!,
        { ...fields[1]!, needs_review: true },
      ])[0]?.countReconciled,
    ).toBe(false);
    expect(observedMetadataProfiles(report, rows, [], now, fields)[0]?.countReconciled).toBe(false);
  });
});

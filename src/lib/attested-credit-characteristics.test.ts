import { describe, expect, it } from "vitest";
import { attestedCreditCharacteristics } from "./attested-credit-characteristics";

const date = "2026-11-29";
const now = new Date("2026-11-29T12:00:00Z");
const row = (id: string, overrides = {}) => ({
  id,
  is_open: true,
  account_type: "revolving",
  ownership_status: "individual",
  balance: 200,
  credit_limit: 1000,
  opened_on: "2024-11-29",
  opened_page: 4,
  ...overrides,
});
const snapshot = {
  report_id: "synthetic",
  bureau: "transunion",
  report_date: date,
  eligible: true,
  confirmed: true,
  fingerprint: "a".repeat(64),
  total: 3,
  open: 3,
  owned_utilization_pct: 20,
  review_rows: [
    row("a"),
    row("b", { balance: 400, credit_limit: 2000, opened_on: "2026-09-29" }),
    row("c", { ownership_status: "authorized_user", credit_limit: 99000 }),
  ],
};
const compute = (raw: unknown) =>
  attestedCreditCharacteristics(raw, "synthetic", "transunion", date, now);

describe("attested credit characteristics", () => {
  it("calculates verified existing limits and ages without AU limit inflation", () => {
    const result = compute(snapshot);
    expect(result).toMatchObject({
      accountCount: 3,
      oldestMonths: 24,
      averageMonths: 16.67,
      newAccounts3mo: 1,
      newAccounts6mo: 1,
      newAccounts12mo: 1,
      newAccounts24mo: 3,
      ownedOpenRevolvingCount: 2,
      ownedRevolvingTotalLimit: 3000,
      ownedRevolvingHighestLimit: 2000,
      ownedRevolvingAverageLimit: 1500,
      ownedRevolvingBalance: 600,
    });
  });
  it.each([
    { confirmed: false },
    { bureau: "equifax" },
    { report_id: "other" },
    { report_date: "2026-11-28" },
    { total: 4 },
    { open: 2 },
    { review_rows: [row("a"), row("a"), row("c")] },
  ])("rejects an incomplete or mismatched snapshot: %j", (patch) => {
    expect(compute({ ...snapshot, ...patch })).toBeNull();
  });
  it("withholds limits if the owned account data contradicts the server utilization", () => {
    const result = compute({ ...snapshot, owned_utilization_pct: 10 });
    expect(result?.ownedRevolvingTotalLimit).toBeNull();
    expect(result?.oldestMonths).toBe(24);
  });
  it("withholds history when any account date or its source page is missing", () => {
    const result = compute({
      ...snapshot,
      review_rows: [row("a", { opened_page: null }), ...snapshot.review_rows.slice(1)],
    });
    expect(result?.oldestMonths).toBeNull();
    expect(result?.newAccounts6mo).toBeNull();
    expect(result?.ownedRevolvingTotalLimit).toBe(3000);
  });
});

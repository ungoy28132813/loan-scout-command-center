import { describe, expect, it } from "vitest";
import {
  currentCardOriginationReference,
  happyMoneyAmountReference,
  prosperAmountScenarios,
} from "./funding-amount-references";

const now = new Date("2026-12-08T12:00:00Z");
const note = {
  id: "bcae0d72-ae30-4bec-8f61-b00d88055915",
  product_type: "personal_loan",
  amount_kind: "loan_cash",
};
describe("dated amount references", () => {
  it("keeps grade caps conditional, exact-product and separate from eligibility", () => {
    const result = prosperAmountScenarios(
      note,
      { min: 24000, max: 39000, planningTarget: 35000 },
      now,
    );
    expect(result?.grades.find((row) => row.grade === "D")).toEqual({
      grade: "D",
      cap: 32000,
      overlap: { min: 24000, max: 32000, target: 32000 },
    });
    expect(result?.grades.find((row) => row.grade === "E")?.overlap).toBeNull();
    expect(prosperAmountScenarios({ ...note, id: "other" }, null, now)).toBeNull();
    expect(prosperAmountScenarios(note, null, now)?.grades).toHaveLength(6);
    expect(prosperAmountScenarios(note, null, new Date("2027-12-08"))).toBeNull();
  });
  it("retains market and lender typical amounts as separate dated references", () => {
    expect(currentCardOriginationReference(now)?.medians.map((row) => row.amount)).toEqual([
      600, 2700, 7000,
    ]);
    expect(happyMoneyAmountReference(note, now)).toBeNull();
    expect(
      happyMoneyAmountReference({ ...note, id: "e74ec2bc-8d71-43da-997b-9a848c615c38" }, now),
    ).toMatchObject({ min: 10000, max: 20000 });
    expect(currentCardOriginationReference(new Date("2027-12-08"))).toBeNull();
  });
});

import { describe, expect, it } from "vitest";
import { personalLoanTypicalComparison } from "./funding-amount-references";

const product = {
  id: "88a93b69-7b1b-46bc-862d-0580079fe1f7",
  product_type: "personal_loan",
  amount_kind: "loan_cash",
};
const now = new Date("2026-12-08T12:00:00Z");

describe("historical personal loan amount comparison", () => {
  it("compares only the documented product and a current dated reference", () => {
    expect(
      personalLoanTypicalComparison(product, { min: 15000, max: 25000, planningTarget: 20000 }, now)
        ?.overlap,
    ).toEqual({ min: 20000, max: 25000 });
    expect(personalLoanTypicalComparison(product, null, now)?.overlap).toBeNull();
    expect(personalLoanTypicalComparison({ ...product, id: "other" }, null, now)).toBeNull();
    expect(personalLoanTypicalComparison(product, null, new Date("2027-12-08"))).toBeNull();
  });
});

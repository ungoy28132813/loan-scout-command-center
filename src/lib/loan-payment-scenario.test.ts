import { describe, expect, it } from "vitest";
import { principalForPayment } from "./loan-payment-scenario";

describe("conditional loan principal math", () => {
  it("uses a fixed payment budget with explicit rate and term", () => {
    expect(principalForPayment(500, 0, 24)).toBe(12000);
    expect(principalForPayment(500, 12, 24)).toBe(10621);
    expect(principalForPayment(500, 12, 60)).toBeGreaterThan(10621);
  });
  it("rejects invalid terms, rates and payment inputs", () => {
    expect(principalForPayment(0, 12, 24)).toBeNull();
    expect(principalForPayment(500, -1, 24)).toBeNull();
    expect(principalForPayment(500, 12, 2.5)).toBeNull();
    expect(principalForPayment(Infinity, 12, 24)).toBeNull();
  });
});

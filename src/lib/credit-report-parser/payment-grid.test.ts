import { describe, expect, it } from "vitest";
import { choosePaymentStatus, hasCompleteObservedHistory } from "./payment-grid";
import type { MonthCell, PayStatus } from "./coordinates";

const votes = (status: PayStatus | null, count: number) =>
  Array<PayStatus | null>(count).fill(status);
const cell = (month: string, status: PayStatus | null): MonthCell => ({
  month,
  status,
  page: 1,
  x: 100,
  y: 100,
  w: 10,
});

describe("payment-grid evidence", () => {
  it("requires a majority of all twenty sample positions", () => {
    expect(choosePaymentStatus([...votes("OK", 11), ...votes(null, 9)])).toBe("OK");
    expect(choosePaymentStatus([...votes("30", 6), ...votes(null, 14)])).toBeNull();
    expect(choosePaymentStatus([...votes("OK", 10), ...votes(null, 10)])).toBeNull();
  });

  it("keeps conflicting colors and incomplete sample sets Unknown", () => {
    expect(choosePaymentStatus([...votes("OK", 10), ...votes("90", 10)])).toBeNull();
    expect(
      choosePaymentStatus([...votes("60", 8), ...votes("30", 7), ...votes(null, 5)]),
    ).toBeNull();
    expect(choosePaymentStatus(votes("OK", 19))).toBeNull();
    expect(choosePaymentStatus(votes(null, 20))).toBeNull();
  });

  it("does not confuse missing histories with complete observed evidence", () => {
    expect(hasCompleteObservedHistory(null)).toBe(false);
    expect(hasCompleteObservedHistory([])).toBe(false);
    expect(hasCompleteObservedHistory([cell("2025-01", "OK"), cell("2025-02", null)])).toBe(false);
    expect(hasCompleteObservedHistory([cell("2025-01", "OK"), cell("2025-02", "30")])).toBe(true);
  });

  it("rejects duplicate or invalid month labels even when colors agree", () => {
    expect(hasCompleteObservedHistory([cell("2025-01", "OK"), cell("2025-01", "OK")])).toBe(false);
    expect(hasCompleteObservedHistory([cell("2025-13", "OK")])).toBe(false);
  });
});

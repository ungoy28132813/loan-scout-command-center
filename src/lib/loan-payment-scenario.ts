/** Fixed-rate, fully amortizing principal scenario. No credit or approval inference. */
export function principalForPayment(payment: number, apr: number, months: number): number | null {
  if (
    !Number.isFinite(payment) ||
    payment <= 0 ||
    !Number.isFinite(apr) ||
    apr < 0 ||
    apr > 100 ||
    !Number.isInteger(months) ||
    months < 1 ||
    months > 360
  )
    return null;
  const rate = apr / 1200;
  const principal =
    rate === 0 ? payment * months : (payment * -Math.expm1(-months * Math.log1p(rate))) / rate;
  return Number.isFinite(principal) ? Math.floor(principal) : null;
}

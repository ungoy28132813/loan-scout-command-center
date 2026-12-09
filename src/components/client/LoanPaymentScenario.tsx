import { useState } from "react";
import { loanBudgetComparison, principalForPayment } from "@/lib/loan-payment-scenario";
import type { QuickProduct } from "@/lib/quick-report-recommendations";

export function LoanPaymentScenario({ products, now }: { products: QuickProduct[]; now: Date }) {
  const [payment, setPayment] = useState("");
  const [apr, setApr] = useState("");
  const [months, setMonths] = useState("");
  const principal =
    payment.trim() && apr.trim() && months.trim()
      ? principalForPayment(Number(payment), Number(apr), Number(months))
      : null;
  const comparisons =
    principal == null
      ? []
      : products.flatMap((product) => {
          const comparison = loanBudgetComparison(product, principal, now);
          return comparison ? [{ product, comparison }] : [];
        });
  const money = (amount: number) =>
    amount.toLocaleString("en-US", {
      style: "currency",
      currency: "USD",
      maximumFractionDigits: 0,
    });
  return (
    <details className="rounded border p-3 text-sm">
      <summary className="cursor-pointer font-medium">
        Optional personal or business loan payment scenario
      </summary>
      <p className="my-2 text-xs text-muted-foreground">
        Enter an affordable monthly payment after existing obligations, and a hypothetical fixed
        annual interest rate and term. These are your assumptions, not lender offers or
        report-derived income. Fees, taxes and other charges are excluded.
      </p>
      <div className="grid gap-2 sm:grid-cols-3">
        <label>
          Monthly payment budget ($)
          <input
            className="w-full rounded border bg-background p-1"
            type="number"
            min="0"
            value={payment}
            onChange={(e) => setPayment(e.target.value)}
          />
        </label>
        <label>
          Annual interest rate (%)
          <input
            className="w-full rounded border bg-background p-1"
            type="number"
            min="0"
            max="100"
            value={apr}
            onChange={(e) => setApr(e.target.value)}
          />
        </label>
        <label>
          Term (months)
          <input
            className="w-full rounded border bg-background p-1"
            type="number"
            min="1"
            max="360"
            value={months}
            onChange={(e) => setMonths(e.target.value)}
          />
        </label>
      </div>
      <p className="mt-2 font-medium">
        {principal == null
          ? "Enter all three valid assumptions."
          : `Illustrative principal: ${principal.toLocaleString("en-US", { style: "currency", currency: "USD", maximumFractionDigits: 0 })}`}
      </p>
      {comparisons.length > 0 && (
        <div className="mt-2 space-y-1 border-t pt-2 text-xs">
          <p className="font-medium">Comparison with current advertised loan ranges</p>
          <p>Rate and term availability are unconfirmed for every listed lender.</p>
          {comparisons.map(({ product, comparison }) => (
            <p key={product.id}>
              {product.name}:{" "}
              {comparison.scenarioMaximum == null
                ? "Scenario below advertised minimum"
                : `Scenario maximum ${money(comparison.scenarioMaximum)}`}{" "}
              (advertised {money(comparison.catalogMin)} to {money(comparison.catalogMax)})
            </p>
          ))}
        </div>
      )}
      <p className="text-xs text-muted-foreground">
        Not an estimated approval or suggested application amount. Actual lender terms, business
        cash flow and ability to repay must be verified. No inputs are saved or transmitted.
      </p>
    </details>
  );
}

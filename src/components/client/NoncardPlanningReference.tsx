import type { noncardPlanningContext } from "@/lib/noncard-planning-context";

const money = (value: number) =>
  value.toLocaleString("en-US", {
    style: "currency",
    currency: "USD",
    maximumFractionDigits: 0,
  });

export function NoncardPlanningReference({
  context,
}: {
  context: ReturnType<typeof noncardPlanningContext>;
}) {
  if (!context) return null;
  if (!context.points.length && !context.cap) return null;
  return (
    <details className="mt-2 rounded border p-2 text-xs">
      <summary className="cursor-pointer font-medium">Loan and line amount research</summary>
      <p className="mt-1 text-muted-foreground">
        Historical institution and portfolio figures are not product-specific offers, approval rates
        or applicant funding estimates.
      </p>
      {context.target != null && (
        <p>
          {context.businessProxy ? "Conditional personal-credit proxy" : "Applicant history target"}
          : {money(context.target)}. Not a lender offer or an affordability assessment.
        </p>
      )}
      {context.cap && (
        <div className="mt-2 border-t pt-2">
          <p className="font-medium">Retained advertised maximum: {money(context.cap.amount)}</p>
          <p>Exact personal-line reference; subject to current terms and credit approval.</p>
          {context.capComparison && (
            <p>
              Historical target is {context.capComparison === "above" ? "above" : "at or below"} the
              archived cap.
            </p>
          )}
          <a
            className="underline"
            href={context.cap.source}
            target="_blank"
            rel="noreferrer noopener"
          >
            Retained rate reference ({context.cap.date})
          </a>
        </div>
      )}
      {context.points.map((point, index) => (
        <div key={index} className="mt-2 border-t pt-2">
          <p className="font-medium">
            {point.label}: {money(point.amount)}
          </p>
          {point.count != null && (
            <p>Reported denominator: {point.count.toLocaleString("en-US")}</p>
          )}
          <p>{point.scope}</p>
          <a className="underline" href={point.source} target="_blank" rel="noreferrer noopener">
            Retained source (period/date {point.date})
          </a>
        </div>
      ))}
    </details>
  );
}

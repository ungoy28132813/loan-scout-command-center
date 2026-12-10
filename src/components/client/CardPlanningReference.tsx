import type { cardPlanningContext } from "@/lib/card-planning-context";

const money = (value: number) =>
  value.toLocaleString("en-US", {
    style: "currency",
    currency: "USD",
    maximumFractionDigits: 0,
  });

export function CardPlanningReference({
  context,
}: {
  context: ReturnType<typeof cardPlanningContext>;
}) {
  if (!context) return null;
  return (
    <details className="mt-2 rounded border p-2 text-xs">
      <summary className="cursor-pointer font-medium">
        Card amount comparisons ({context.points.length} reference points)
      </summary>
      <p className="mt-1 text-muted-foreground">
        These are comparison points, not an expected approval range. No score band is assigned and
        no new limit is inferred.
      </p>
      {context.target != null && (
        <p className="mt-1">
          {context.businessProxy ? "Conditional personal-credit proxy" : "Applicant history target"}
          : {money(context.target)}. Not a lender offer.
        </p>
      )}
      {!context.personal && (
        <p className="mt-1 text-muted-foreground">
          Business spending capacity, cash flow and guarantee requirements need separate review.
          Personal-card market medians are not business-card limits.
        </p>
      )}
      {context.points.length === 0 && (
        <p className="mt-1">No supported card-limit comparison points for this product.</p>
      )}
      {context.points.map((point, index) => (
        <div key={index} className="mt-2 border-t pt-2">
          <p className="font-medium">
            {point.label}: {money(point.amount)}
          </p>
          <p>{point.scope}</p>
          {point.comparison && (
            <p>
              Historical target is {point.comparison} this reference
              {point.comparison === "equal" ? " (same amount)." : "."}
            </p>
          )}
          <a className="underline" href={point.source} target="_blank" rel="noreferrer noopener">
            Retained source ({point.date})
          </a>
        </div>
      ))}
    </details>
  );
}

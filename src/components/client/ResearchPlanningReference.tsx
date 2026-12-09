import type { researchPlanning } from "@/lib/research-planning";

const labels = {
  historical_and_typical: "Applicant history overlaps reported typical range",
  applicant_history: "Applicant historical amount scenario",
  reported_typical: "Reported typical range only",
  published_bounds: "Advertised bounds only",
  offer_only: "Individual lender offer required",
  conflicting_references: "Historical or published references do not overlap",
  reported_condition_conflict: "Reported condition conflict; no planning scenario",
  context_only: "Research context only; no supported amount",
  unknown: "No supported amount reference",
};

const money = (value: number | null) =>
  value == null
    ? "Not disclosed"
    : value.toLocaleString("en-US", {
        style: "currency",
        currency: "USD",
        maximumFractionDigits: 0,
      });

export function ResearchPlanningReference({
  planning,
}: {
  planning: ReturnType<typeof researchPlanning>;
}) {
  return (
    <div className="mt-2 rounded border p-2 text-xs">
      <p className="font-medium">{labels[planning.basis]}</p>
      {planning.range && (
        <p>
          {money(planning.range.min)} to {money(planning.range.max)}
        </p>
      )}
      <p className="text-muted-foreground">
        {planning.individualized
          ? "Uses documented account history; not a lender offer or repayment assessment."
          : "Not an individualized funding estimate."}{" "}
        No approval probability inferred.
      </p>
      {planning.source && (
        <a className="underline" href={planning.source} target="_blank" rel="noreferrer noopener">
          Amount reference source
        </a>
      )}
    </div>
  );
}

import type { reportEstimationPresentation } from "@/lib/report-estimation-integration";

type Estimation = ReturnType<typeof reportEstimationPresentation>;
const percent = (value: number) => `${Math.round(value * 100)}%`;
const money = (value: number) =>
  value.toLocaleString("en-US", {
    style: "currency",
    currency: "USD",
    maximumFractionDigits: 0,
  });

const statusText: Record<Estimation["status"], string> = {
  scope_unavailable: "Exact report and product estimation scope is incomplete.",
  no_released_model: "Estimation scope prepared; no reviewed model has been released for it.",
  release_conflict: "Conflicting model releases; estimates are withheld.",
  release_invalid: "Model release is expired or inconsistent; estimates are withheld.",
  released_model: "Reviewed historical cohort estimate, not a lender decision.",
};

export function ReportEstimationSummary({
  kind,
  estimation,
}: {
  kind: string | null;
  estimation?: Estimation;
}) {
  const funding =
    kind === "loan_cash"
      ? estimation?.estimatedLoanAmount
      : kind === "credit_limit"
        ? estimation?.estimatedCreditLimit
        : null;
  const probability = estimation?.approvalProbability;
  return (
    <>
      <div className="grid grid-cols-2 gap-2">
        <div className="rounded bg-muted p-2">
          <p className="text-xs text-muted-foreground">Approval odds</p>
          <p className="font-semibold">
            {probability == null ? "Not available" : percent(probability)}
          </p>
          {estimation?.approvalInterval && (
            <p className="text-xs text-muted-foreground">
              Cohort rate interval: {percent(estimation.approvalInterval[0])} to{" "}
              {percent(estimation.approvalInterval[1])}
            </p>
          )}
        </div>
        <div className="rounded bg-muted p-2">
          <p className="text-xs text-muted-foreground">
            {kind === "loan_cash" ? "Estimated loan amount" : "Estimated credit limit"}
          </p>
          <p className="font-semibold">
            {funding ? `${money(funding.lower)} to ${money(funding.upper)}` : "Not available"}
          </p>
          {funding && (
            <p className="text-xs text-muted-foreground">
              Median: {money(funding.median)} if approved
            </p>
          )}
        </div>
      </div>
      {estimation && (
        <p className="text-xs text-muted-foreground">{statusText[estimation.status]}</p>
      )}
      {estimation?.release && (
        <p className="text-xs text-muted-foreground">
          Model {estimation.release.id}; evaluated {estimation.release.evaluatedOn} with{" "}
          {estimation.release.trainCount} earlier and {estimation.release.holdoutCount} later
          observations. The interval describes the historical cohort rate, not individual certainty.
          Funding is conditional on approval, not an offer or an affordability recommendation.
        </p>
      )}
    </>
  );
}

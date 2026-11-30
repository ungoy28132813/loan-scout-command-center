import type {
  EstimationScopeReason,
  reportEstimationPresentation,
} from "@/lib/report-estimation-integration";

type Estimation = ReturnType<typeof reportEstimationPresentation> & {
  scopeReason?: EstimationScopeReason | null;
};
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

const scopeText: Record<EstimationScopeReason, string> = {
  application_mode_unknown: "Application type is unknown; individual model lookup is withheld.",
  funding_kind_mismatch: "The stored product and funding types disagree.",
  product_scope_missing: "The exact product channel or funding type is not documented.",
  report_scores_incomplete: "A supported, verified credit score is missing from the tri-merge.",
  no_current_primary_rule: "No applicable approved primary-source rule is stored.",
  policy_not_current: "The applicable policy evidence is stale, future-dated or invalid.",
  condition_unmet: "At least one documented condition is not met.",
  exact_score_rule_missing:
    "The lender's exact score model and bureau requirement are not established.",
  exact_score_unavailable: "The report cannot satisfy the documented exact score comparison.",
  condition_inconsistent: "The evaluated conditions do not reconcile with the stored policy.",
  scope_invalid: "The report and policy cannot form a valid aggregate model scope.",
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
            {kind === "loan_cash"
              ? "Estimated loan amount"
              : kind === "credit_limit"
                ? "Estimated credit limit"
                : "Estimated funding"}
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
        <p className="text-xs text-muted-foreground">
          {estimation.status === "scope_unavailable" && estimation.scopeReason
            ? scopeText[estimation.scopeReason]
            : statusText[estimation.status]}
        </p>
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

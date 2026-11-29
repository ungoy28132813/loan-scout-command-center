import { useQuery } from "@tanstack/react-query";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { loadReportOnlyScreening } from "@/lib/load-report-only-screening";

export function ReportOnlyScreeningPanel({ clientId }: { clientId: string }) {
  const screening = useQuery({
    queryKey: ["report-only-screening", clientId],
    queryFn: () => loadReportOnlyScreening(clientId),
    enabled: false,
    retry: false,
    gcTime: 0,
  });
  const result = screening.data;
  return (
    <Card>
      <CardHeader>
        <CardTitle className="label-caps">Credit report only</CardTitle>
      </CardHeader>
      <CardContent className="space-y-3 text-sm">
        <p>
          Screen the latest staff-verified tri-merge against documented lender conditions without a
          funding goal, questionnaire or business profile. Business eligibility and all facts not
          established by the report remain unverified.
        </p>
        <Button onClick={() => void screening.refetch()} disabled={screening.isFetching}>
          {screening.isFetching ? "Screening…" : "Screen latest tri-merge"}
        </Button>
        {!screening.isFetching && screening.isError && (
          <p role="alert">
            {screening.error instanceof Error ? screening.error.message : "Screening failed."}
          </p>
        )}
        {!screening.isFetching && !screening.isError && result && (
          <div className="space-y-3">
            <p>
              Report date: {result.reportDate} · {result.rows.length} in-scope catalog products.
              Diagnostic credit conditions only; no approval probability, eligibility conclusion or
              saved strategy. Refresh after any evidence or policy change. Products with more
              distinct documented credit areas met appear first; ties do not imply a difference in
              compatibility. Unknown and unapproved criteria earn no credit.
            </p>
            {result.warnings.length > 0 && <p role="alert">{result.warnings.join(" ")}</p>}
            {result.rows.length === 0 && <p>No in-scope products are available in the catalog.</p>}
            {result.rows.map((row) => (
              <details key={row.product.id} className="rounded border p-3">
                <summary className="cursor-pointer">
                  <b>
                    {(row.product.lenders as { name: string } | null)?.name ?? "Lender unknown"} ·{" "}
                    {row.product.name}
                  </b>{" "}
                  · {row.product.product_type.replaceAll("_", " ")} ·{" "}
                  {row.compatibility.group === 3
                    ? "Documented credit condition not met"
                    : row.compatibility.group === 0
                      ? "Documented credit areas met"
                      : row.compatibility.group === 1
                        ? "Partial supporting credit evidence"
                        : "Insufficient evaluated credit evidence"}
                  {" · "}
                  {row.compatibility.met.length} distinct credit areas met
                </summary>
                <p className="mt-2 text-muted-foreground">
                  {row.conditions.length === 0
                    ? "No active primary rules for this exact product."
                    : "Only the listed conditions were compared. Remaining requirements and research may be incomplete."}
                </p>
                <dl className="mt-2 space-y-1">
                  <div>
                    <dt className="inline font-medium">Met: </dt>
                    <dd className="inline">{row.compatibility.met.join(", ") || "None"}</dd>
                  </div>
                  <div>
                    <dt className="inline font-medium">Not met: </dt>
                    <dd className="inline">{row.compatibility.unmet.join(", ") || "None"}</dd>
                  </div>
                  <div>
                    <dt className="inline font-medium">Partial: </dt>
                    <dd className="inline">{row.compatibility.partial.join(", ") || "None"}</dd>
                  </div>
                  <div>
                    <dt className="inline font-medium">Unknown: </dt>
                    <dd className="inline">{row.compatibility.unknown.join(", ") || "None"}</dd>
                  </div>
                  <div>
                    <dt className="inline font-medium">No active primary rule in this area: </dt>
                    <dd className="inline">
                      {row.compatibility.notDocumented.join(", ") || "None"}
                    </dd>
                  </div>
                </dl>
                <p className="mt-2 text-muted-foreground">
                  {row.passes} individual conditions met / {row.failures} not met / {row.unknowns}{" "}
                  unknown. Non-report conditions are displayed but do not affect credit ranking.
                </p>
                {row.pending > 0 && (
                  <p className="text-muted-foreground">
                    {row.pending} primary research item(s) await owner review; not evaluated.
                  </p>
                )}
                {row.conditions.map((condition, index) => (
                  <div key={`${condition.rule_id}-${index}`} className="mt-2 border-t pt-2">
                    <b>{condition.label}</b> · {condition.outcome}
                    <p>
                      Required: {condition.required} · Observed: {condition.observed}
                    </p>
                    <p>{condition.explanation}</p>
                    <p className="text-xs text-muted-foreground">
                      {condition.source_title} · verified {condition.verified_on}
                    </p>
                  </div>
                ))}
              </details>
            ))}
          </div>
        )}
      </CardContent>
    </Card>
  );
}

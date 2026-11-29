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
              saved strategy. Refresh after any evidence or policy change.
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
                  {row.failures > 0
                    ? "Documented condition not met"
                    : row.passes > 0
                      ? "Some documented conditions met"
                      : "Insufficient evaluated evidence"}
                  {" · "}
                  {row.passes} met / {row.failures} not met / {row.unknowns} unknown
                </summary>
                <p className="mt-2 text-muted-foreground">
                  {row.conditions.length === 0
                    ? "No active primary rules for this exact product."
                    : "Only the listed conditions were compared. Remaining requirements and research may be incomplete."}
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

import { useQuery } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { calibrationIntake } from "@/lib/calibration-intake";
import type { OutcomeApplication, OutcomeEvidence } from "@/lib/prediction-outcome-evidence";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";

const pageSize = 500;

/** Owner view, existing database RLS remains authoritative. Cache only aggregate counts. */
async function loadIntake(products: { id: string }[]) {
  const applications: OutcomeApplication[] = [];
  const outcomes: OutcomeEvidence[] = [];
  let cursor: string | undefined;
  for (;;) {
    let query = supabase
      .from("applications")
      .select("id,client_id,product_id,status,status_date")
      .order("id")
      .limit(pageSize);
    if (cursor) query = query.gt("id", cursor);
    const { data, error } = await query;
    if (error) throw error;
    applications.push(...data);
    if (data.length < pageSize) break;
    cursor = data[data.length - 1]!.id;
  }
  cursor = undefined;
  for (;;) {
    let query = supabase
      .from("application_outcomes")
      .select(
        "application_id,client_id,outcome_source,verification_status,outcome_date,evidence_document_id,verified_at,verified_by,approved_amount",
      )
      .order("application_id")
      .limit(pageSize);
    if (cursor) query = query.gt("application_id", cursor);
    const { data, error } = await query;
    if (error) throw error;
    outcomes.push(...data);
    if (data.length < pageSize) break;
    cursor = data[data.length - 1]!.application_id;
  }
  return calibrationIntake(products, applications, outcomes, new Date());
}

export function CalibrationIntakePanel({
  products,
  ownerId,
}: {
  products: { id: string; name: string }[];
  ownerId: string;
}) {
  const q = useQuery({
    queryKey: ["calibration-intake", ownerId, products.map((product) => product.id).sort()],
    queryFn: () => loadIntake(products),
    staleTime: 0,
    gcTime: 0,
  });
  return (
    <Card>
      <CardHeader>
        <CardTitle className="label-caps">Automatic calibration intake</CardTitle>
        <p className="text-sm text-muted-foreground">
          All catalog products and tracked applications enter this assessment automatically, with no
          historical date cutoff. Preliminary labels are not training samples. Public research,
          self-reports and unlinked profiles are context, not verified decisions.
        </p>
      </CardHeader>
      <CardContent className="space-y-3">
        <Button
          size="sm"
          variant="outline"
          disabled={q.isFetching}
          onClick={() => void q.refetch()}
        >
          Refresh readiness
        </Button>
        {q.isError ? (
          <p role="alert" className="text-sm text-destructive">
            Intake unavailable. Missing records must not be interpreted as zero.
          </p>
        ) : q.isPending ? (
          <p className="text-sm">Assessing tracked applications…</p>
        ) : (
          <>
            <p className="text-sm">
              {q.data.products.length} catalog products · {q.data.totals.enrolled} enrolled
              applications · {q.data.totals.preliminaryDecisions} preliminary decision labels ·{" "}
              {q.data.totals.preliminaryAmounts} preliminary amounts · {q.data.totals.trainingReady}{" "}
              training-ready
            </p>
            <p className="text-xs text-muted-foreground">
              Unmapped applications: {q.data.unmapped.enrolled}. Unlinked outcome records:{" "}
              {q.data.orphanOutcomes}. Training still requires immutable pre-application evidence,
              authorized observations and independent validation.
            </p>
            <details className="text-sm">
              <summary className="cursor-pointer">Readiness by product</summary>
              <div className="mt-2 overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead>
                    <tr>
                      <th>Product</th>
                      <th>Enrolled</th>
                      <th>Evidence pending</th>
                      <th>Preliminary labels</th>
                      <th>Preliminary amounts</th>
                    </tr>
                  </thead>
                  <tbody>
                    {q.data.products.map((row) => (
                      <tr key={row.productId} className="border-t">
                        <td className="py-1">
                          {products.find((product) => product.id === row.productId)?.name}
                        </td>
                        <td>{row.enrolled}</td>
                        <td>{row.awaitingEvidence}</td>
                        <td>{row.preliminaryDecisions}</td>
                        <td>{row.preliminaryAmounts}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </details>
          </>
        )}
      </CardContent>
    </Card>
  );
}

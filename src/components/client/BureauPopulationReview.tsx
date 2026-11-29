import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";

type ReviewRow = {
  id: string;
  creditor: string;
  last4: string | null;
  account_type: string | null;
  is_open: boolean | null;
  balance: number | null;
  credit_limit: number | null;
  ownership_status: string | null;
  opened_on: string | null;
  reported_on: string | null;
  source_page: number | null;
  ownership_page: number | null;
  opened_page: number | null;
  reported_page: number | null;
};
type Evidence = {
  report_id: string;
  bureau: string;
  report_date: string | null;
  eligible: boolean;
  confirmed: boolean;
  fingerprint: string;
  total: number;
  open: number;
  owned_utilization_pct: number | null;
  review_rows: ReviewRow[];
  summary_pages: { key: string; value: number; page: number }[];
};

export function BureauPopulationReview({
  reportId,
  canEdit,
  onSaved,
}: {
  reportId: string;
  canEdit: boolean;
  onSaved: () => void;
}) {
  const [busy, setBusy] = useState<string | null>(null);
  const q = useQuery({
    queryKey: ["population-evidence", reportId],
    queryFn: async () => {
      const result = await Promise.all(
        ["transunion", "experian", "equifax"].map((bureau) =>
          supabase.rpc("bureau_population_evidence", { _report_id: reportId, _bureau: bureau }),
        ),
      );
      if (result.some((row) => row.error)) throw new Error("Could not load exact bureau evidence");
      return result.flatMap((row) => (row.data ? [row.data as unknown as Evidence] : []));
    },
  });
  const confirm = async (e: Evidence) => {
    if (
      !e.eligible ||
      q.isFetching ||
      !window.confirm(
        "I checked every displayed identity, account type, open status, known balance, limit, ownership and dates, as well as both summary counts, against the original PDF. All accounts for this bureau are represented once. Missing readings remain unknown. Confirm this exact source population?",
      )
    )
      return;
    setBusy(e.bureau);
    try {
      const { error } = await supabase.rpc("confirm_bureau_population", {
        _report_id: e.report_id,
        _bureau: e.bureau,
        _fingerprint: e.fingerprint,
      });
      if (error) throw new Error(error.message);
      await q.refetch();
      onSaved();
      toast.success("Exact bureau population confirmed. No approval or publication inferred.");
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Confirmation failed");
    } finally {
      setBusy(null);
    }
  };
  if (q.isError)
    return (
      <p role="alert" className="text-xs">
        Population verification is unavailable. No attested derived values can be used.
      </p>
    );
  return (
    <section className="space-y-2 rounded border p-3 text-xs">
      <h3 className="font-medium">Independent full-population review</h3>
      <p className="text-muted-foreground">
        Compare the complete listed bureau population and summary with the original PDF. Only the
        exact current fingerprint is valid. Missing fields remain unknown. Derived utilization is
        used only for an owner-approved rule explicitly matching its definition.
      </p>
      {q.isFetching && <p>Checking current evidence…</p>}
      {(q.data ?? []).map((e) => (
        <details className="rounded border p-2" key={e.bureau}>
          <summary className="cursor-pointer">
            <strong className="capitalize">{e.bureau}</strong> | {" "}
            {e.confirmed && !q.isFetching
              ? "Population confirmed"
              : e.eligible
                ? "Ready for independent review"
                : "Incomplete evidence"}
          </summary>
          <div className="space-y-2 pt-2">
            <div>
              Snapshot: {e.report_date ?? "Unknown"} | {e.total} total / {e.open} open
            </div>
            {(e.summary_pages ?? []).map((f, i) => (
              <div key={i}>
                {f.key}: {f.value} (p{f.page})
              </div>
            ))}
            <div className="max-h-64 overflow-auto">
              {e.review_rows.map((row) => (
                <div key={row.id} className="border-b p-2">
                  <b>
                    {row.creditor} | {row.last4 ?? "Unknown"} | p{row.source_page ?? "?"}
                  </b>
                  <div>
                    {row.account_type ?? "Unknown type"} | {" "}
                    {row.is_open == null ? "Unknown status" : row.is_open ? "Open" : "Closed"}  
                    balance {row.balance ?? "Unknown"} | limit {row.credit_limit ?? "Unknown"}
                  </div>
                  <div>
                    Ownership {row.ownership_status ?? "Unknown"} (p{row.ownership_page ?? "?"})  
                    opened {row.opened_on ?? "Unknown"} (p{row.opened_page ?? "?"}) | reported{" "}
                    {row.reported_on ?? "Unknown"} (p{row.reported_page ?? "?"})
                  </div>
                </div>
              ))}
            </div>
            {e.confirmed && !q.isFetching && (
              <div>
                Attested owned open revolving utilization:{" "}
                {e.owned_utilization_pct == null
                  ? "Unknown"
                  : e.owned_utilization_pct.toFixed(2) + "%"}
              </div>
            )}
            {canEdit && e.eligible && !e.confirmed && (
              <Button
                size="sm"
                variant="outline"
                disabled={busy !== null || q.isFetching}
                onClick={() => void confirm(e)}
              >
                Confirm complete bureau from PDF
              </Button>
            )}
          </div>
        </details>
      ))}
    </section>
  );
}

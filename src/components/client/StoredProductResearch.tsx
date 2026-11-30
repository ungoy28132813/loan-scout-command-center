import { useQuery } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { validHttpsUrl } from "@/lib/lender-research";
import { storedCreditReference } from "@/lib/stored-credit-reference";
import type { reportCreditProfile } from "@/lib/report-credit-profile";

/** Fetch only existing public product research; compare report readings in memory. */
export function StoredProductResearch({
  productId,
  profile,
}: {
  productId: string;
  profile?: ReturnType<typeof reportCreditProfile> | undefined;
}) {
  const query = useQuery({
    queryKey: ["stored-product-research", productId],
    queryFn: async () => {
      const result = await supabase
        .from("source_review_candidates")
        .select(
          "id, product_id, criterion, scope, source_title, source_url, source_locator, verified_on, effective_date, evidence_status, review_status, representable, not_enforced_reason, rule_key, threshold, bureau, score_model, lookback_months",
          { count: "exact" },
        )
        .eq("product_id", productId)
        .in("review_status", ["pending", "kept_as_note"])
        .order("criterion");
      if (result.error || result.count == null || result.count !== (result.data?.length ?? 0))
        throw new Error("Stored research could not be completely loaded.");
      return result.data ?? [];
    },
    retry: false,
    gcTime: 0,
    refetchOnMount: "always",
  });
  if (query.isFetching) return <p className="text-xs">Loading saved research…</p>;
  if (query.isError) return <p role="alert">Unable to load stored research. Reopen to retry.</p>;
  return (
    <section className="space-y-2 rounded border p-2 text-xs">
      <p className="font-medium">Stored research only, not an underwriting decision</p>
      <p>
        These existing findings are not active matching rules. They do not generate approval odds,
        approval amounts or eligibility conclusions.
      </p>
      {query.data?.length === 0 && <p>No pending or retained research notes for this product.</p>}
      {query.data?.map((item) => (
        <div key={item.id} className="space-y-1 border-t pt-2">
          <p className="font-medium">{item.criterion}</p>
          <p>Scope: {item.scope}</p>
          <p>
            {item.review_status === "pending" ? "Pending review" : "Retained as note"} ·{" "}
            {item.evidence_status.replaceAll("_", " ")}
          </p>
          {item.not_enforced_reason && <p>Not enforced: {item.not_enforced_reason}</p>}
          <StoredCreditReference candidate={item} profile={profile} />
          <p>
            {item.source_title} · recorded check {item.verified_on}
            {item.effective_date ? ` · effective ${item.effective_date}` : ""}
            {item.source_locator ? ` · ${item.source_locator}` : ""}
            {validHttpsUrl(item.source_url) && (
              <>
                {" · "}
                <a
                  className="underline"
                  href={item.source_url}
                  target="_blank"
                  rel="noopener noreferrer"
                >
                  Source
                </a>
              </>
            )}
          </p>
        </div>
      ))}
    </section>
  );
}

function StoredCreditReference({
  candidate,
  profile,
}: {
  candidate: Parameters<typeof storedCreditReference>[0];
  profile?: ReturnType<typeof reportCreditProfile> | undefined;
}) {
  const reference = storedCreditReference(candidate, profile);
  if (!reference) return null;
  return (
    <div className="space-y-1 rounded border p-2">
      <p className="font-medium">
        {reference.label}: {reference.threshold}
      </p>
      {reference.readings.length === 0 && <p>No comparable modeled score in this report.</p>}
      {reference.readings.map((reading) => (
        <p key={`${reading.bureau}-${reading.label}`}>
          {reading.bureau} · {reading.label}: {reading.value ?? "Unknown"}
        </p>
      ))}
      <p>{reference.limitation} No eligibility or approval conclusion is drawn.</p>
    </div>
  );
}

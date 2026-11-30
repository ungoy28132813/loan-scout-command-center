import type { StoredResearchCandidate } from "@/lib/pending-research";
import { validHttpsUrl } from "@/lib/lender-research";
import { storedCreditReference } from "@/lib/stored-credit-reference";
import type { reportCreditProfile } from "@/lib/report-credit-profile";

/** Display saved research from the same screened snapshot; no independent database read. */
export function StoredProductResearch({
  items,
  profile,
}: {
  items: readonly StoredResearchCandidate[];
  profile?: ReturnType<typeof reportCreditProfile> | undefined;
}) {
  return (
    <section className="space-y-2 rounded border p-2 text-xs">
      <p className="font-medium">Stored research only, not an underwriting decision</p>
      <p>
        These existing findings are not active matching rules. They do not generate approval odds,
        approval amounts or eligibility conclusions.
      </p>
      {items.length === 0 && <p>No pending or retained research notes for this product.</p>}
      {items.map((item) => (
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

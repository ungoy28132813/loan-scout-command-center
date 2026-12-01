import type { StoredResearchCandidate } from "@/lib/pending-research";
import { validHttpsUrl } from "@/lib/lender-research";
import { preparationNote } from "@/lib/priority-preparation";
import { storedReferenceFreshness } from "@/lib/stored-credit-reference";

/** Display saved research from the same screened snapshot; no independent database read. */
export function StoredProductResearch({
  items,
  snapshotDate,
}: {
  items: readonly StoredResearchCandidate[];
  snapshotDate: string;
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
          <p>
            {storedReferenceFreshness(item, new Date(snapshotDate)) === "review_due"
              ? "Source review due; numerical reference withheld."
              : "Within recorded review window; not an approved rule."}
          </p>
          <PreparationStep candidate={item} snapshotDate={snapshotDate} />
          <p>
            {item.source_title} · recorded check {item.verified_on}
            {item.version_label ? ` · version ${item.version_label}` : ""}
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

function PreparationStep({
  candidate,
  snapshotDate,
}: {
  candidate: StoredResearchCandidate;
  snapshotDate: string;
}) {
  const note = preparationNote(candidate);
  if (!note) return null;
  const stale = storedReferenceFreshness(candidate, new Date(snapshotDate)) === "review_due";
  return (
    <div className="space-y-1 rounded border p-2">
      <p className="font-medium">{note.phase} preparation · advisory only</p>
      {stale ? (
        <p>Source is stale; recheck current terms before using this step.</p>
      ) : (
        <p>{note.action}</p>
      )}
      <p>{note.limitation}</p>
    </div>
  );
}

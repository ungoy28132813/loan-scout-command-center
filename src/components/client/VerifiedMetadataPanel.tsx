import {
  observedMetadataProfiles,
  type MetadataReport,
  type MetadataAccount,
  type MetadataReview,
  type PopulationField,
} from "@/lib/verified-metadata-analysis";
export type { MetadataReview } from "@/lib/verified-metadata-analysis";

export function VerifiedMetadataPanel({
  report,
  accounts,
  reviews,
  fields,
}: {
  report: MetadataReport;
  accounts: MetadataAccount[];
  reviews: MetadataReview[];
  fields: PopulationField[];
}) {
  const profiles = observedMetadataProfiles(report, accounts, reviews, new Date(), fields);
  return (
    <section className="space-y-2 rounded border p-3 text-xs">
      <h3 className="font-medium">Independently reviewed account characteristics</h3>
      <p className="text-muted-foreground">
        Observed accounts only. All observed rows must be individually reviewed, and ordinary
        account facts and the snapshot must also be confirmed. Full bureau population and
        lender-specific coverage are not established; these values never determine eligibility.
      </p>
      <div className="grid gap-2 sm:grid-cols-3">
        {profiles.map((p) => (
          <div key={p.bureau} className="space-y-1 rounded border p-2">
            <strong className="capitalize">{p.bureau}</strong>
            <div>
              Metadata reviewed: {p.confirmed} / {p.observed}
            </div>
            <div>Observed set ready: {p.allReviewed ? "Yes" : "No"}</div>
            <div>
              Printed total: {p.printedTotal ?? "Unknown"}; observed: {p.observed}
            </div>
            <div>
              Printed open: {p.printedOpen ?? "Unknown"}; observed open:{" "}
              {p.observedOpen ?? "Unknown"}
            </div>
            <div>Count reconciliation: {p.countReconciled ? "Agrees" : "Not established"}</div>
            <div>Owned open revolving balance: {p.ownedBalance?.toLocaleString() ?? "Unknown"}</div>
            <div>Owned open revolving limit: {p.ownedLimit?.toLocaleString() ?? "Unknown"}</div>
            <div>
              Owned utilization:{" "}
              {p.ownedUtilization == null ? "Unknown" : p.ownedUtilization.toFixed(2) + "%"}
            </div>
            <div>Oldest account (months): {p.oldestMonths ?? "Unknown"}</div>
            <div>Average age (months): {p.averageMonths ?? "Unknown"}</div>
            <div>
              New accounts (3 / 6 / 12 / 24 mo): {p.newAccounts3mo ?? "Unknown"} /{" "}
              {p.newAccounts6mo ?? "Unknown"} / {p.newAccounts12mo ?? "Unknown"} /{" "}
              {p.newAccounts24mo ?? "Unknown"}
            </div>
          </div>
        ))}
      </div>
    </section>
  );
}

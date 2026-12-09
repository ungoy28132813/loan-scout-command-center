import {
  generalResearchContext,
  productResearchContext,
  researchContextSummary,
} from "@/lib/research-context";

type Reference = ReturnType<typeof generalResearchContext>[number];

function EvidenceRows({ sources }: { sources: Reference[] }) {
  return (
    <div className="mt-2 space-y-3">
      {sources.map((source) => (
        <div key={source.id} className="space-y-1 border-t pt-2">
          <div className="font-medium capitalize">{source.kind.replaceAll("_", " ")}</div>
          <p className="text-muted-foreground">
            {source.publicationDate && <>Retained source date: {source.publicationDate}. </>}
            {source.periodEnd && <>Reporting period end: {source.periodEnd}. </>}
            {source.datePrecision && <>{source.datePrecision}. </>}
            {!source.publicationDate && !source.periodEnd && "Source date not established. "}
            {source.scope}
          </p>
          {source.metrics.length > 0 && (
            <ul className="list-disc space-y-1 pl-4">
              {source.metrics.map((metric) => (
                <li key={metric}>{metric}</li>
              ))}
            </ul>
          )}
          <a className="underline" href={source.source} target="_blank" rel="noreferrer noopener">
            Archived public source
          </a>
        </div>
      ))}
    </div>
  );
}

export function ProductResearchContext({
  product,
}: {
  product: { id: string; product_type: string };
}) {
  const context = productResearchContext(product);
  if (!context) return null;
  return (
    <details className="mt-2 text-xs">
      <summary className="cursor-pointer font-medium">
        Historical lender research ({context.sources.length})
      </summary>
      <p className="mt-1 text-muted-foreground">
        {context.status === "not_established"
          ? "Product-specific funded distribution not established."
          : context.status.replaceAll("_", " ") + "."}{" "}
        Archived context only; not current eligibility, a predicted approval or an individual
        amount.
      </p>
      <EvidenceRows sources={context.sources} />
    </details>
  );
}

export function GeneralResearchContext() {
  return (
    <details className="rounded border p-3 text-xs">
      <summary className="cursor-pointer font-medium">
        Research archive: {researchContextSummary.products} catalog products,{" "}
        {researchContextSummary.sources} sources
      </summary>
      <p className="mt-1 text-muted-foreground">
        Snapshot {researchContextSummary.snapshot}. Product-specific references appear in each row.
        These additional references are not mapped to individual products and do not affect
        rankings.
      </p>
      <EvidenceRows sources={generalResearchContext()} />
    </details>
  );
}

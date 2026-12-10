import {
  generalResearchContext,
  productResearchContext,
  researchContextSummary,
} from "@/lib/research-context";
import { communityResearch, communityResearchCount } from "@/lib/community-research";

type Reference = ReturnType<typeof generalResearchContext>[number];

function CommunityRows({ productId }: { productId: string | null }) {
  const rows = communityResearch(productId);
  if (!rows.length) return null;
  return (
    <details className="mt-2 text-xs">
      <summary className="cursor-pointer font-medium">
        {rows.length} archived community observations (unverified)
      </summary>
      <p className="text-muted-foreground">
        Reported events, not independent or representative samples. Dates are publication or
        follow-up dates. No approval-rate or amount inference.
      </p>
      {rows.map((row, index) => (
        <div key={index} className="mt-2 border-t pt-2">
          <p>
            {row.issuer} · {row.product} · {row.outcome.replaceAll("_", " ")} · {row.published}
          </p>
          {row.startingLimit != null && (
            <p>Reported starting limit: ${row.startingLimit.toLocaleString("en-US")}</p>
          )}
          <p>{row.scoreDisclosure}</p>
          <p>{row.context}</p>
          <a className="underline" href={row.source} target="_blank" rel="noreferrer noopener">
            Original report
          </a>
        </div>
      ))}
    </details>
  );
}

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
      <CommunityRows productId={product.id} />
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
      <p className="mt-2 text-muted-foreground">
        {communityResearchCount} archived community events; only unambiguous catalog matches appear
        under individual products. All others remain unassigned.
      </p>
      <CommunityRows productId={null} />
    </details>
  );
}

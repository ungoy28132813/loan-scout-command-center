import snapshot from "./research-context-snapshot.json";

type Source = (typeof snapshot.sources)[keyof typeof snapshot.sources];

const sources: Readonly<Record<string, Source>> = snapshot.sources;
const products = new Map(snapshot.products.map((product) => [product.id, product]));

export const researchContextSummary = {
  snapshot: snapshot.snapshot,
  products: snapshot.products.length,
  sources: Object.keys(sources).length,
};

function resolveSources(refs: readonly string[]) {
  return refs.flatMap((id) => {
    const source = sources[id];
    return source && source.source.startsWith("https://") ? [{ id, ...source }] : [];
  });
}

/** Historical context only. No eligibility, rank, odds or personalized amount effects. */
export function productResearchContext(product: { id: string; product_type: string }) {
  const entry = products.get(product.id);
  if (!entry || entry.type !== product.product_type) return null;
  return { status: entry.status, sources: resolveSources(entry.refs) };
}

export function generalResearchContext() {
  return resolveSources(snapshot.unmapped);
}

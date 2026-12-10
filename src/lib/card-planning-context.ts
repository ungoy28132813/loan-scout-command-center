import { currentCardOriginationReference } from "./funding-amount-references";
import { communityResearch } from "./community-research";
import { storedReferenceFreshness } from "./stored-credit-reference";
import type { StoredResearchCandidate } from "./pending-research";
import type { reportPlanningRange } from "./report-planning-range";
import snapshot from "./research-context-snapshot.json";

type Product = { id: string; product_type: string; amount_kind: string };
type History = ReturnType<typeof reportPlanningRange>;
type Point = {
  kind: "market_median" | "existing_portfolio_mean" | "reported_starting_limit" | "archived_cap";
  label: string;
  amount: number;
  date: string;
  source: string;
  scope: string;
};

const matureLimits = [
  { id: "6cbc5fc2-22f9-46f0-ab3e-9a2bef261c4f", key: "bofa", amount: 19754 },
  { id: "6856d793-59f5-44a1-9c15-631bc512fa46", key: "chase", amount: 16411 },
  { id: "ff496a06-d378-4554-965c-7d6f354461eb", key: "fnbo", amount: 20110 },
] as const;

/** Amount comparisons only. Never turn market statistics or anecdotes into a predicted range. */
export function cardPlanningContext(
  product: Product,
  history: History,
  now: Date,
  conflict: boolean,
  notes: readonly StoredResearchCandidate[] = [],
) {
  const personal = product.product_type === "credit_card";
  const business = product.product_type === "business_credit_card";
  if ((!personal && !business) || product.amount_kind !== "credit_limit") return null;
  const points: Point[] = [];
  const market = personal ? currentCardOriginationReference(now) : null;
  if (market) {
    for (const row of market.medians) {
      points.push({
        kind: "market_median",
        label: `New personal-card market median: reported score group ${row.scoreGroup}`,
        amount: row.amount,
        date: market.publishedOn,
        source: market.source,
        scope: "Large-bank market aggregate; no lender or applicant score-band assignment.",
      });
    }
  }
  const mature = personal ? matureLimits.find((item) => item.id === product.id) : null;
  if (mature) {
    const source = snapshot.sources[mature.key];
    const date = source.periodEnd ?? source.publicationDate;
    if (date && Date.parse(date) <= now.getTime()) {
      points.push({
        kind: "existing_portfolio_mean",
        label: "Issuer trust mean current limit",
        amount: mature.amount,
        date,
        source: source.source,
        scope: source.scope + ". Not an original limit or product-specific estimate.",
      });
    }
  }
  const expectedType =
    product.id === "6856d793-59f5-44a1-9c15-631bc512fa46"
      ? "credit_card"
      : product.id === "398cc09d-c632-4344-bfbb-92ca6c115732"
        ? "business_credit_card"
        : null;
  const seen = new Set<string>();
  if (product.product_type === expectedType) {
    for (const row of communityResearch(product.id)) {
      if (
        row.outcome !== "approved" ||
        row.startingLimit == null ||
        row.startingLimit <= 0 ||
        !Number.isFinite(row.startingLimit) ||
        !row.published.startsWith("2026-") ||
        Date.parse(row.published) > now.getTime() ||
        seen.has(row.source)
      )
        continue;
      seen.add(row.source);
      points.push({
        kind: "reported_starting_limit",
        label: "Unverified exact-card starting-limit report",
        amount: row.startingLimit,
        date: row.published,
        source: row.source,
        scope: row.context + ". Self-reported; not a representative sample.",
      });
    }
  }
  if (business && product.id === "a3489c64-e3f8-4634-9e3c-beb97ac1bd90") {
    const source = snapshot.sources.navyBizJuly;
    if (Date.parse(source.publicationDate) <= now.getTime()) {
      points.push({
        kind: "reported_starting_limit",
        label: "Unverified exact-card starting-limit report",
        amount: 15000,
        date: source.publicationDate,
        source: source.source,
        scope: source.scope,
      });
    }
  }
  const cap = notes.find(
    (note) =>
      business &&
      product.id === "3143314c-a041-4e08-a751-4234720f32d3" &&
      note.product_id === product.id &&
      note.seed_key === "fnbo-evergreen-business-offer-region-limit-20261130" &&
      note.source_url === "https://www.fnbo.com/small-business/credit-cards/evergreen" &&
      note.criterion ===
        "Advertised card offer is channel-specific, location coverage may vary, and published maximum credit limit is $50,000." &&
      note.review_status === "kept_as_note" &&
      note.evidence_status === "primary_source_pending_owner" &&
      storedReferenceFreshness(note, now) === "within_review_window" &&
      Date.parse(note.verified_on) <= now.getTime(),
  );
  if (cap) {
    points.push({
      kind: "archived_cap",
      label: "Archived channel-specific advertised maximum",
      amount: 50000,
      date: cap.verified_on,
      source: cap.source_url,
      scope:
        "Undated offer checked on the stated date; confirm current channel and location. Not a predicted limit.",
    });
  }
  const target = !conflict && history ? history.planningTarget : null;
  return {
    personal,
    target,
    businessProxy: business && target != null,
    points: points.map((point) => ({
      ...point,
      comparison:
        target != null && point.kind !== "archived_cap"
          ? target < point.amount
            ? "below"
            : target > point.amount
              ? "above"
              : "equal"
          : null,
    })),
    approvalProbability: null,
    estimatedCreditLimit: null,
  };
}

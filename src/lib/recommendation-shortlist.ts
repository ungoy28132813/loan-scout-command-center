import type { creditCompatibility } from "./report-only-screening";

export const recommendationFamilies = [
  { key: "all", label: "All products" },
  { key: "credit_card", label: "Personal credit cards" },
  { key: "business_credit_card", label: "Business credit cards" },
  { key: "personal_loan", label: "Personal loans" },
  { key: "personal_line_of_credit", label: "Personal credit lines" },
  { key: "credit_card_feature", label: "Card features" },
  { key: "business_funding", label: "Business loans and credit lines" },
] as const;

export type RecommendationFamily = (typeof recommendationFamilies)[number]["key"];

type ScreeningRow = {
  product: { id: string; product_type: string };
  compatibility: ReturnType<typeof creditCompatibility>;
  advisoryContext?: readonly string[];
  screeningSupported?: boolean;
  activeRuleCount?: number;
  storedReferences?: readonly {
    label: string;
    ruleKey: string;
    threshold: number;
    comparison?: string;
    readings: readonly { value: number | null }[];
  }[];
};

/** Advisory alignment is separate from verified eligibility. Require every
 * available comparable reading to align; never select the highest bureau.
 */
export function guidanceReasons(row: ScreeningRow): string[] {
  if (row.compatibility.unmet.length || row.screeningSupported === false) return [];
  // Advisory score notes cannot become a positive lead when this product has
  // approved rules but none of those rules could be compared with the report.
  if (row.activeRuleCount && row.compatibility.met.length === 0 && row.compatibility.partial.length === 0) return [];
  const reasons = new Set<string>();
  for (const reference of row.storedReferences ?? []) {
    if (reference.ruleKey !== "min_score") continue;
    const values = reference.readings.map((reading) => reading.value);
    if (
      !values.length ||
      !values.every(
        (value) =>
          value != null &&
          Number.isFinite(value) &&
          (reference.comparison === "gt"
            ? value > reference.threshold
            : value >= reference.threshold),
      )
    )
      continue;
    reasons.add(
      `${reference.label}: available scores align with ${reference.comparison === "gt" ? ">" : "≥"} ${reference.threshold}. Confirm lender bureau and model before applying.`,
    );
  }
  return [...reasons];
}

/** Only display a rank for positive, documented credit-area comparisons.
 * Equal evidence is tied; catalog entries with no evidence are not recommendations.
 */
export function recommendationShortlist<T extends ScreeningRow>(
  rows: readonly T[],
  family: RecommendationFamily,
) {
  const filtered = rows.filter(({ product }) =>
    family === "all"
      ? true
      : family === "business_funding"
        ? ["business_loan", "business_line_of_credit"].includes(product.product_type)
        : product.product_type === family,
  );
  const supported = filtered
    .filter((row) => row.compatibility.group === 0 && row.screeningSupported !== false)
    .sort(
      (a, b) =>
        b.compatibility.met.length - a.compatibility.met.length ||
        a.product.id.localeCompare(b.product.id),
    );
  const counts = new Map<number, number>();
  for (const row of supported) {
    const met = row.compatibility.met.length;
    counts.set(met, (counts.get(met) ?? 0) + 1);
  }
  let rank = 0;
  let previous = -1;
  const shortlist = supported.map((row, index) => {
    const met = row.compatibility.met.length;
    if (met !== previous) rank = index + 1;
    previous = met;
    return { row, rank, tied: (counts.get(met) ?? 0) > 1 };
  });
  const review = filtered.filter((row) => row.compatibility.group === 1);
  const insufficient = filtered.filter((row) => row.compatibility.group === 2);
  const unmet = filtered.filter((row) => row.compatibility.group === 3);
  const guidance = [...review, ...insufficient]
    .map((row) => ({ row, reasons: guidanceReasons(row) }))
    .filter(({ reasons }) => reasons.length > 0)
    .sort(
      (a, b) =>
        Number(b.reasons.some((reason) => reason.startsWith("Stored minimum-score"))) -
          Number(a.reasons.some((reason) => reason.startsWith("Stored minimum-score"))) ||
        a.row.product.id.localeCompare(b.row.product.id),
    )
    .map((entry) => ({
      ...entry,
      tier: entry.reasons.some((reason) => reason.startsWith("Stored minimum-score"))
        ? "Published minimum guidance"
        : "Typical profile guidance",
    }));
  return { shortlist, guidance, review, insufficient, unmet, total: filtered.length };
}

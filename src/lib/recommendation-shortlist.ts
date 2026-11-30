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
};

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
    .filter((row) => row.compatibility.group === 0)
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
  return { shortlist, review, insufficient, unmet, total: filtered.length };
}

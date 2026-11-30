/** Compare JSON returned by the database without treating query row order as evidence. */
function canonicalJson(value: unknown): string {
  if (Array.isArray(value)) return "[" + value.map(canonicalJson).join(",") + "]";
  if (value !== null && typeof value === "object") {
    const object = value as Record<string, unknown>;
    return (
      "{" +
      Object.keys(object)
        .sort()
        .map((key) => JSON.stringify(key) + ":" + canonicalJson(object[key]))
        .join(",") +
      "}"
    );
  }
  return JSON.stringify(value) ?? "undefined";
}

export interface ScreeningEvidence {
  reports: readonly unknown[];
  fields: readonly unknown[];
  products: readonly unknown[];
  rules: readonly unknown[];
  research: readonly unknown[];
  populations: unknown;
}

const rowSet = (rows: readonly unknown[]) => rows.map(canonicalJson).sort();

export function assertStableScreeningEvidence(
  first: ScreeningEvidence,
  second: ScreeningEvidence,
): void {
  const groups = ["reports", "fields", "products", "rules", "research"] as const;
  const changed =
    groups.some(
      (group) => canonicalJson(rowSet(first[group])) !== canonicalJson(rowSet(second[group])),
    ) || canonicalJson(first.populations) !== canonicalJson(second.populations);
  if (changed)
    throw new Error("Report or lender evidence changed during screening. Refresh before matching.");
}

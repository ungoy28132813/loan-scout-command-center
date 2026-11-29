import type { Bureau } from "./match-engine";

export function attestedOwnedValue(
  raw: unknown,
  reportId: string,
  bureau: Bureau,
  date: string,
): number | null {
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) return null;
  const evidence = raw as Record<string, unknown>;
  const value = evidence["owned_utilization_pct"];
  return evidence["report_id"] === reportId &&
    evidence["bureau"] === bureau &&
    evidence["report_date"] === date &&
    evidence["eligible"] === true &&
    evidence["confirmed"] === true &&
    typeof evidence["fingerprint"] === "string" &&
    /^[a-f0-9]{64}$/.test(evidence["fingerprint"]) &&
    typeof value === "number" &&
    Number.isFinite(value) &&
    value >= 0
    ? value
    : null;
}

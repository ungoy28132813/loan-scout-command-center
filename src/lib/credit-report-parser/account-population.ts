import { BUREAUS, type Bureau } from "./types";
import { integer, type CoordinateReport, type Tradeline } from "./coordinates";

export function bureauReportsTradeline(tl: Tradeline, bureau: Bureau) {
  return [
    "Account Number",
    "Balance Owed",
    "High Balance",
    "Account Status",
    "Account Rating",
    "Date Opened",
    "Credit Limit",
  ].some((key) => Boolean(tl.fields[key]?.[bureau]));
}

function explicitState(value: string | null | undefined): boolean | null {
  const normalized = value?.trim().toLowerCase();
  return normalized === "open" ? true : normalized === "closed" ? false : null;
}

/** Do not interpret "not open", ambiguous text, or conflicting status columns
 * as a definite open/closed account.
 */
export function reportedAccountState(tl: Tradeline, bureau: Bureau): boolean | null {
  const raw = tl.fields["Account Status"]?.[bureau];
  const status = explicitState(raw);
  const rating = explicitState(tl.fields["Account Rating"]?.[bureau]);
  if (raw?.trim() && status == null) return null;
  if (status != null && rating != null && status !== rating) return null;
  return status ?? rating;
}

export function accountPopulationReconciliation(report: CoordinateReport) {
  return BUREAUS.map((bureau) => {
    const accounts = report.tradelines.filter((tl) => bureauReportsTradeline(tl, bureau));
    const states = accounts.map((tl) => reportedAccountState(tl, bureau));
    const observedOpen = states.filter((state) => state === true).length;
    const observedClosed = states.filter((state) => state === false).length;
    const unknown = states.filter((state) => state == null).length;
    const total = integer(report.summary["Total Accounts"]?.[bureau]);
    const open = integer(report.summary["Open Accounts"]?.[bureau]);
    const rawClosed = report.summary["Closed Accounts"]?.[bureau];
    const closed = integer(rawClosed);
    const mismatch =
      (total != null && total !== accounts.length) ||
      (open != null && (unknown > 0 || open !== observedOpen)) ||
      (rawClosed != null && (closed == null || unknown > 0 || closed !== observedClosed));
    const populationIssue =
      total != null && accounts.length < total
        ? "missing_detail"
        : total != null && accounts.length > total
          ? "excess_detail"
          : mismatch
            ? "status_or_summary_conflict"
            : total == null || open == null || unknown > 0
              ? "insufficient_detail"
              : null;
    return {
      bureau,
      populationIssue,
      total,
      observedTotal: accounts.length,
      observedOpen,
      observedClosed,
      unknown,
      mismatch,
      reconciled: total != null && open != null && unknown === 0 && !mismatch,
    };
  });
}

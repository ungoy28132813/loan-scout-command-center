/** Browser-local characteristics; never a lender score or verified underwriting fact. */
import { BUREAUS, type Bureau } from "./types";
import { integer, money, type CoordinateReport } from "./coordinates";
import { calendarMonthCutoff, parseDate } from "./text";
import type { CrossFootSummary } from "./intake";

export interface BureauProfile {
  bureau: Bureau;
  accountCount: number;
  openCount: number | null;
  reportedPayments: number | null;
  ownedRevolvingBalance: number | null;
  ownedRevolvingLimit: number | null;
  ownedUtilization: number | null;
  oldestMonths: number | null;
  averageMonths: number | null;
  newAccounts6mo: number | null;
  newAccounts12mo: number | null;
  inquiries6mo: number | null;
  authorizedOrTerminated: number | null;
  reconciled: boolean;
}

export function buildBureauProfiles(
  report: CoordinateReport,
  checks: CrossFootSummary,
): BureauProfile[] {
  return BUREAUS.map((bureau) => {
    const rows = report.tradelines.filter((t) =>
      [
        "Account Number",
        "Balance Owed",
        "High Balance",
        "Account Status",
        "Account Rating",
        "Date Opened",
        "Credit Limit",
      ].some((key) => t.fields[key]?.[bureau]),
    );
    const date = report.personal.reportDate[bureau];
    const states = rows.map((t) => t.fields["Account Status"]?.[bureau]?.toLowerCase());
    const openCount = states.every((s) => s === "open" || s === "closed")
      ? states.filter((s) => s === "open").length
      : null;
    const reconciled =
      checks.accountsReconciled &&
      checks.balancesReconciled &&
      checks.paymentsReconciled &&
      checks.noOcrOrTruncation &&
      checks.noStructuralConflicts &&
      checks.reportDateValid &&
      integer(report.summary["Open Accounts"]?.[bureau]) === openCount &&
      openCount != null;
    const owners = rows.map((t) => t.fields["Account Description"]?.[bureau]?.toLowerCase());
    const owned = rows.filter(
      (t, i) =>
        states[i] === "open" &&
        /^(revolving|line of credit)$/i.test(t.section) &&
        (owners[i] === "individual" || owners[i] === "joint"),
    );
    const ownershipKnown = rows.every(
      (t, i) =>
        states[i] !== "open" ||
        !/^(revolving|line of credit)$/i.test(t.section) ||
        ["individual", "joint", "authorized user", "terminated"].includes(owners[i] ?? ""),
    );
    const balances = owned.map((t) => money(t.fields["Balance Owed"]?.[bureau]));
    const limits = owned.map((t) => money(t.fields["Credit Limit"]?.[bureau]));
    const complete =
      reconciled &&
      ownershipKnown &&
      owned.length > 0 &&
      balances.every((v) => v != null) &&
      limits.every((v) => v != null && v > 0);
    const balance = complete ? balances.reduce<number>((sum, v) => sum + v!, 0) : null;
    const limit = complete ? limits.reduce<number>((sum, v) => sum + v!, 0) : null;
    const dates = rows.map((t) => parseDate(t.fields["Date Opened"]?.[bureau]));
    const validDates =
      reconciled && date != null && dates.length > 0 && dates.every((d) => d != null && d <= date);
    const months =
      validDates && date
        ? dates.map((d) => {
            const end = new Date(date);
            const start = new Date(d!);
            return (
              (end.getUTCFullYear() - start.getUTCFullYear()) * 12 +
              end.getUTCMonth() -
              start.getUTCMonth() -
              Number(end.getUTCDate() < start.getUTCDate())
            );
          })
        : [];
    const newCount = (window: number) =>
      validDates && date
        ? dates.filter((d) => d! >= calendarMonthCutoff(date, window)).length
        : null;
    return {
      bureau,
      accountCount: rows.length,
      openCount: reconciled ? openCount : null,
      reportedPayments: reconciled ? money(report.summary["Payments"]?.[bureau]) : null,
      ownedRevolvingBalance: balance,
      ownedRevolvingLimit: limit,
      ownedUtilization: balance != null && limit ? (100 * balance) / limit : null,
      oldestMonths: months.length ? Math.max(...months) : null,
      averageMonths: months.length
        ? Math.round(months.reduce((a, b) => a + b, 0) / months.length)
        : null,
      newAccounts6mo: newCount(6),
      newAccounts12mo: newCount(12),
      inquiries6mo:
        reconciled && checks.inquiriesReconciled && date
          ? report.inquiries.filter(
              (q) =>
                q.bureau === bureau && q.date <= date && q.date >= calendarMonthCutoff(date, 6),
            ).length
          : null,
      authorizedOrTerminated:
        reconciled && owners.every((v) => v != null)
          ? owners.filter((v) => v === "authorized user" || v === "terminated").length
          : null,
      reconciled,
    };
  });
}

/** Hypothetical balance reduction only; no change to scores or application eligibility. */
export function paydownToTarget(profile: BureauProfile, target: number): number | null {
  if (
    !Number.isFinite(target) ||
    target < 0 ||
    target > 100 ||
    profile.ownedRevolvingBalance == null ||
    profile.ownedRevolvingLimit == null
  )
    return null;
  return Math.max(
    0,
    Math.ceil(
      (profile.ownedRevolvingBalance - (profile.ownedRevolvingLimit * target) / 100) * 100,
    ) / 100,
  );
}

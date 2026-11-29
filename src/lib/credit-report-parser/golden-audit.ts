import { BUREAUS, type ParseResult } from "./types";
import { sourceKey, type CoordinateReport, type SourceSpan } from "./coordinates";
import { last4 } from "./text";

export type AuditValue = string | number | boolean | null;
export type AuditReadings = Record<string, AuditValue>;

/** Browser-local underwriting fields only. No full account numbers or personal identity fields. */
export function coordinateReadings(report: CoordinateReport): AuditReadings {
  const readings: AuditReadings = {};
  readings["scoreModel"] = report.scoreModel;
  for (const bureau of BUREAUS) {
    readings[sourceKey("scores", bureau)] = report.scores[bureau];
    readings[sourceKey("reportDate", bureau)] = report.personal.reportDate[bureau];
    for (const [key, values] of Object.entries(report.summary))
      readings[sourceKey("summary", bureau, key)] = values[bureau];
  }
  for (const [index, account] of report.tradelines.entries()) {
    const block = index + 1;
    readings[sourceKey("accounts", block, "section")] = account.section;
    readings[sourceKey("accounts", block, "creditor")] = account.creditor;
    for (const bureau of BUREAUS) {
      for (const [key, values] of Object.entries(account.fields))
        readings[sourceKey("accounts", block, bureau, key)] =
          key === "Account Number" ? last4(values[bureau]) : values[bureau];
      for (const key of ["d30", "d60", "d90"] as const)
        readings[sourceKey("accounts", block, bureau, "Days Late", key)] =
          account.daysLate[bureau]?.[key] ?? null;
      const months = new Map<string, number>();
      for (const cell of account.paymentHistory2Years[bureau] ?? []) {
        const count = (months.get(cell.month) ?? 0) + 1;
        months.set(cell.month, count);
        readings[sourceKey("accounts", block, bureau, "payment", cell.month, count)] = cell.status;
      }
    }
  }
  for (const [index, inquiry] of report.inquiries.entries()) {
    const key = sourceKey("inquiries", index + 1);
    readings[sourceKey(key, "bureau")] = inquiry.bureau;
    readings[sourceKey(key, "date")] = inquiry.date;
    readings[sourceKey(key, "creditor")] = inquiry.creditor;
  }
  return readings;
}

/** Match-facing facts are checked separately from source readings, including unexpected facts. */
export function matchingReadings(result: ParseResult): AuditReadings {
  const out: AuditReadings = {};
  out["result/reportDate"] = result.reportDate;
  out["result/reportType"] = result.reportType;
  for (const [index, score] of result.scores.entries()) {
    const key = sourceKey("result", "scores", index + 1);
    out[sourceKey(key, "bureau")] = score.bureau;
    out[sourceKey(key, "value")] = score.value;
    out[sourceKey(key, "model")] = score.model;
    out[sourceKey(key, "scoreDate")] = score.scoreDate;
  }
  for (const [index, field] of result.fields.entries()) {
    const key = sourceKey("result", "fields", index + 1);
    out[sourceKey(key, "bureau")] = field.bureau;
    out[sourceKey(key, "key")] = field.key;
    out[sourceKey(key, "value")] = field.value;
  }
  for (const [index, account] of result.tradelines.entries()) {
    const key = sourceKey("result", "accounts", index + 1);
    for (const field of [
      "bureau",
      "creditor",
      "last4",
      "accountType",
      "balance",
      "creditLimit",
      "isOpen",
      "lateCount",
      "isCollection",
      "isChargeoff",
    ] as const)
      out[sourceKey(key, field)] = account[field];
    for (const field of ["ownership", "openedOn", "reportedOn"] as const)
      out[sourceKey(key, field)] = account.metadata?.[field] ?? null;
  }
  return out;
}

export interface GoldenCounts {
  matchedKnown: number;
  matchedUnknown: number;
  mismatches: number;
  missing: number;
  unexpected: number;
  knownAccuracy: number | null;
}

/** Exact comparison against independent labels. Neither missing nor extra fields can pass. */
export function compareGolden(expected: AuditReadings, actual: AuditReadings): GoldenCounts {
  let matchedKnown = 0;
  let matchedUnknown = 0;
  let mismatches = 0;
  let missing = 0;
  let unexpected = 0;
  for (const key of Object.keys(expected)) {
    if (!Object.hasOwn(actual, key)) missing++;
    else if (expected[key] !== actual[key]) mismatches++;
    else if (expected[key] === null) matchedUnknown++;
    else matchedKnown++;
  }
  for (const key of Object.keys(actual)) if (!Object.hasOwn(expected, key)) unexpected++;
  const denominator = matchedKnown + mismatches + missing + unexpected;
  return {
    matchedKnown,
    matchedUnknown,
    mismatches,
    missing,
    unexpected,
    knownAccuracy: denominator ? matchedKnown / denominator : null,
  };
}

/** A second deterministic geometry read is diagnostic, not independent ground truth. */
export function compareCoordinateRetry(
  primary: CoordinateReport,
  retry: CoordinateReport,
): "agreement" | "conflict" {
  if (!retry.recognized) return "conflict";
  const comparison = compareGolden(coordinateReadings(primary), coordinateReadings(retry));
  return comparison.mismatches || comparison.missing || comparison.unexpected
    ? "conflict"
    : "agreement";
}

export interface GoldenLabelFile {
  schemaVersion: 1;
  pdfSha256: string;
  independentlyLabeled: true;
  readings: AuditReadings;
}

/** Labels are accepted only from a manually prepared local file bound to the exact PDF. */
export function parseGoldenLabels(value: unknown): GoldenLabelFile {
  if (!value || typeof value !== "object") throw new Error("Invalid label file.");
  const v = value as Record<string, unknown>;
  if (
    v["schemaVersion"] !== 1 ||
    v["independentlyLabeled"] !== true ||
    typeof v["pdfSha256"] !== "string" ||
    !/^[a-f0-9]{64}$/i.test(v["pdfSha256"]) ||
    !v["readings"] ||
    typeof v["readings"] !== "object" ||
    Array.isArray(v["readings"])
  )
    throw new Error("Invalid label file.");
  const entries = Object.entries(v["readings"]);
  if (!entries.length || entries.length > 200_000) throw new Error("Invalid label count.");
  for (const [key, reading] of entries) {
    if (
      !key ||
      key.length > 250 ||
      (reading !== null &&
        typeof reading !== "string" &&
        typeof reading !== "boolean" &&
        (typeof reading !== "number" || !Number.isFinite(reading)))
    )
      throw new Error("Invalid label entry.");
  }
  return {
    schemaVersion: 1,
    pdfSha256: v["pdfSha256"].toLowerCase(),
    independentlyLabeled: true,
    readings: Object.fromEntries(entries) as AuditReadings,
  };
}

/** A corpus threshold is a measured sample result, never a claim about unseen reports. */
export function summarizeGoldenCorpus(reports: readonly GoldenCounts[]) {
  const totals = reports.reduce(
    (sum, row) => ({
      matchedKnown: sum.matchedKnown + row.matchedKnown,
      matchedUnknown: sum.matchedUnknown + row.matchedUnknown,
      mismatches: sum.mismatches + row.mismatches,
      missing: sum.missing + row.missing,
      unexpected: sum.unexpected + row.unexpected,
    }),
    { matchedKnown: 0, matchedUnknown: 0, mismatches: 0, missing: 0, unexpected: 0 },
  );
  const denominator = totals.matchedKnown + totals.mismatches + totals.missing + totals.unexpected;
  const accuracy = denominator ? totals.matchedKnown / denominator : null;
  return {
    ...totals,
    reports: reports.length,
    accuracy,
    targetMet:
      reports.length >= 2 &&
      denominator >= 1000 &&
      totals.missing === 0 &&
      totals.unexpected === 0 &&
      accuracy !== null &&
      accuracy >= 0.999,
  };
}

/** Map printed source locations to the same local audit keys used by the label file. */
export function auditLocations(
  report: CoordinateReport,
  result?: ParseResult,
): Record<string, SourceSpan[]> {
  const out = { ...report.sourceLocations };
  for (const bureau of BUREAUS) {
    const date = out[sourceKey("personal", bureau, "Credit Report Date")];
    if (date) out[sourceKey("reportDate", bureau)] = date;
  }
  for (const [index, account] of report.tradelines.entries()) {
    const block = index + 1;
    const heading = out[sourceKey("accounts", block, "heading")];
    if (heading) out[sourceKey("accounts", block, "creditor")] = heading;
    for (const bureau of BUREAUS) {
      const late = out[sourceKey("accounts", block, bureau, "Days Late")];
      if (late)
        for (const key of ["d30", "d60", "d90"])
          out[sourceKey("accounts", block, bureau, "Days Late", key)] = late;
      const months = new Map<string, number>();
      for (const cell of account.paymentHistory2Years[bureau] ?? []) {
        const count = (months.get(cell.month) ?? 0) + 1;
        months.set(cell.month, count);
        out[sourceKey("accounts", block, bureau, "payment", cell.month, count)] = [
          { page: cell.page, x: cell.x, y: cell.y, width: cell.w },
        ];
      }
    }
  }
  for (const [index] of report.inquiries.entries()) {
    const key = sourceKey("inquiries", index + 1);
    const spans = out[key];
    if (spans)
      for (const field of ["bureau", "date", "creditor"]) out[sourceKey(key, field)] = spans;
  }
  if (result) {
    const copy = (key: string, sources: string[]) => {
      const spans = sources.flatMap((source) =>
        source === "headers" ? (out[source] ?? []).slice(0, 3) : (out[source] ?? []),
      );
      if (spans.length) out[key] = spans;
    };
    const dates = BUREAUS.map((b) => sourceKey("reportDate", b));
    copy("result/reportDate", dates);
    copy("result/reportType", ["headers"]);
    for (const [index, score] of result.scores.entries()) {
      const key = sourceKey("result", "scores", index + 1);
      copy(sourceKey(key, "bureau"), ["headers", sourceKey("scores", score.bureau)]);
      copy(sourceKey(key, "value"), [sourceKey("scores", score.bureau)]);
      copy(sourceKey(key, "model"), ["scoreModel"]);
      copy(sourceKey(key, "scoreDate"), dates);
    }
    const summaries: Record<string, string> = {
      total_tradelines: "Total Accounts",
      open_tradelines: "Open Accounts",
      delinquent_accounts_count: "Delinquent",
      inquiries_24mo: "Inquiries (2 Years)",
      utilization_pct: "Revolving Utilization",
    };
    for (const [index, field] of result.fields.entries()) {
      const key = sourceKey("result", "fields", index + 1);
      const summary = summaries[field.key];
      const sources = summary
        ? [sourceKey("summary", field.bureau, summary)]
        : field.key.startsWith("inquiries_")
          ? [
              ...dates,
              sourceKey("summary", field.bureau, "Inquiries (2 Years)"),
              ...report.inquiries.flatMap((q, n) =>
                q.bureau === field.bureau ? [sourceKey("inquiries", n + 1)] : [],
              ),
            ]
          : [];
      for (const part of ["bureau", "key", "value"]) copy(sourceKey(key, part), sources);
    }
    for (const [index, account] of result.tradelines.entries()) {
      const block = Number(account.reconcileKey.match(/^blk:(\d+)$/)?.[1]) + 1;
      if (!Number.isFinite(block)) continue;
      const key = sourceKey("result", "accounts", index + 1);
      const source = (label: string) => sourceKey("accounts", block, account.bureau, label);
      const heading = sourceKey("accounts", block, "heading");
      const section = sourceKey("accounts", block, "section");
      copy(sourceKey(key, "bureau"), ["headers", source("Account Number")]);
      copy(sourceKey(key, "creditor"), [heading]);
      copy(sourceKey(key, "last4"), [source("Account Number")]);
      copy(sourceKey(key, "ownership"), [source("Account Description")]);
      copy(sourceKey(key, "openedOn"), [source("Date Opened")]);
      copy(sourceKey(key, "reportedOn"), [source("Date Reported")]);
      copy(sourceKey(key, "accountType"), [section, source("Account Type")]);
      copy(sourceKey(key, "balance"), [source("Balance Owed")]);
      copy(sourceKey(key, "creditLimit"), [source("Credit Limit")]);
      copy(sourceKey(key, "isOpen"), [source("Account Status"), source("Account Rating")]);
      copy(sourceKey(key, "lateCount"), [source("Days Late")]);
      copy(sourceKey(key, "isCollection"), [
        section,
        source("Payment Status"),
        source("Account Type"),
      ]);
      copy(sourceKey(key, "isChargeoff"), [
        source("Payment Status"),
        source("Account Status"),
        source("Account Rating"),
      ]);
    }
  }
  return out;
}

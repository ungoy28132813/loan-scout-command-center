import type { Bureau } from "./match-engine";
import { attestedOwnedValue } from "./population-evidence";
import { calendarMonthCutoff } from "./credit-report-parser/text";

interface EvidenceRecord {
  report_id?: unknown;
  bureau?: unknown;
  report_date?: unknown;
  eligible?: unknown;
  confirmed?: unknown;
  fingerprint?: unknown;
  review_rows?: unknown;
  total?: unknown;
  open?: unknown;
  id?: unknown;
  is_open?: unknown;
  opened_on?: unknown;
  opened_page?: unknown;
  account_type?: unknown;
  ownership_status?: unknown;
  balance?: unknown;
  credit_limit?: unknown;
}

const record = (value: unknown): EvidenceRecord | null =>
  value && typeof value === "object" && !Array.isArray(value)
    ? (value as EvidenceRecord)
    : null;
const money = (value: unknown): value is number =>
  typeof value === "number" && Number.isFinite(value) && value >= 0;
const validDate = (value: unknown): value is string =>
  typeof value === "string" &&
  /^\d{4}-\d{2}-\d{2}$/.test(value) &&
  Number.isFinite(Date.parse(value)) &&
  new Date(value).toISOString().slice(0, 10) === value;
const validPage = (value: unknown) =>
  typeof value === "number" && Number.isInteger(value) && value >= 1 && value <= 80;
const round = (value: number) => Math.round(value * 100) / 100;

function ageMonths(start: string, end: string) {
  const a = new Date(start);
  const b = new Date(end);
  return (
    (b.getUTCFullYear() - a.getUTCFullYear()) * 12 +
    b.getUTCMonth() -
    a.getUTCMonth() -
    Number(b.getUTCDate() < a.getUTCDate())
  );
}

/** Aggregate the existing staff-attested server snapshot, never a partial account list. */
export function attestedCreditCharacteristics(
  raw: unknown,
  reportId: string,
  bureau: Bureau,
  date: string,
  now: Date,
) {
  const evidence = record(raw);
  if (
    !evidence ||
    evidence.report_id !== reportId ||
    evidence.bureau !== bureau ||
    evidence.report_date !== date ||
    evidence.eligible !== true ||
    evidence.confirmed !== true ||
    typeof evidence.fingerprint !== "string" ||
    !/^[a-f0-9]{64}$/.test(evidence.fingerprint) ||
    !validDate(date) ||
    Date.parse(date) > now.getTime() ||
    !Array.isArray(evidence.review_rows) ||
    evidence.review_rows.length === 0 ||
    evidence.total !== evidence.review_rows.length
  )
    return null;

  const rows = evidence.review_rows.map(record);
  const ids = new Set(rows.map((row) => row?.id));
  if (
    rows.some(
      (row) => !row || typeof row.id !== "string" || !row.id || typeof row.is_open !== "boolean",
    ) ||
    ids.size !== rows.length ||
    rows.filter((row) => row?.is_open === true).length !== evidence.open
  )
    return null;
  const opened = rows.map((row) => row?.opened_on);
  const datesComplete = rows.every(
    (row) => validDate(row?.opened_on) && row.opened_on <= date && validPage(row.opened_page),
  );
  const ages = datesComplete ? opened.map((value) => ageMonths(value as string, date)) : [];
  const newCount = (months: number) =>
    datesComplete
      ? opened.filter((value) => (value as string) >= calendarMonthCutoff(date, months)).length
      : null;

  const owned = rows.filter(
    (row) =>
      row?.is_open === true &&
      row.account_type === "revolving" &&
      ["individual", "joint"].includes(String(row.ownership_status)),
  );
  const scopeKnown = rows.every(
    (row) =>
      row?.is_open === false ||
      ["mortgage", "auto", "student", "installment"].includes(String(row?.account_type)) ||
      (row?.account_type === "revolving" &&
        ["individual", "joint", "authorized_user", "terminated"].includes(
          String(row.ownership_status),
        )),
  );
  const utilization = attestedOwnedValue(raw, reportId, bureau, date);
  const moneyComplete =
    scopeKnown &&
    utilization != null &&
    owned.length > 0 &&
    owned.every((row) => money(row?.balance) && money(row?.credit_limit) && row.credit_limit > 0);
  const total = moneyComplete
    ? owned.reduce((sum, row) => sum + (row!.credit_limit as number), 0)
    : null;
  const balance = moneyComplete
    ? owned.reduce((sum, row) => sum + (row!.balance as number), 0)
    : null;
  const consistent =
    total != null &&
    balance != null &&
    utilization != null &&
    Number.isFinite(total) &&
    Number.isFinite(balance) &&
    total > 0 &&
    Math.abs((100 * balance) / total - utilization) < 0.000001;

  return {
    accountCount: rows.length,
    openAccountCount: rows.filter((row) => row?.is_open === true).length,
    oldestMonths: ages.length ? Math.max(...ages) : null,
    averageMonths: ages.length
      ? round(ages.reduce((sum, age) => sum + age, 0) / ages.length)
      : null,
    newAccounts3mo: newCount(3),
    newAccounts6mo: newCount(6),
    newAccounts12mo: newCount(12),
    newAccounts24mo: newCount(24),
    ownedOpenRevolvingCount: scopeKnown ? owned.length : null,
    ownedRevolvingTotalLimit: consistent ? round(total) : null,
    ownedRevolvingHighestLimit: consistent
      ? Math.max(...owned.map((row) => row!.credit_limit as number))
      : null,
    ownedRevolvingAverageLimit: consistent ? round(total / owned.length) : null,
    ownedRevolvingBalance: consistent ? round(balance) : null,
  };
}

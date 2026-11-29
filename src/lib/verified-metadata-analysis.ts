import { calendarMonthCutoff } from "./credit-report-parser/text";

export interface MetadataReview {
  id: string;
  report_id: string;
  client_id: string;
  report_date: string;
  reviewed_by: string;
  reviewed_at: string;
}
export interface MetadataAccount {
  id: string;
  report_id: string;
  client_id: string;
  bureau: string;
  creditor: string;
  account_ref_last4: string | null;
  account_type: string | null;
  is_open: boolean | null;
  balance: number | null;
  credit_limit: number | null;
  needs_review: boolean;
  ownership_status: string | null;
  opened_on: string | null;
  reported_on: string | null;
}
export interface PopulationField {
  report_id: string;
  bureau: string;
  field_key: string;
  value: number | null;
  status: string;
  needs_review: boolean;
  source_page: number | null;
  confidence: string | null;
}
export interface MetadataReport {
  id: string;
  client_id: string;
  report_date: string | null;
  extraction_status: string;
}

const validDate = (value: string | null) =>
  value != null &&
  /^\d{4}-\d{2}-\d{2}$/.test(value) &&
  Number.isFinite(Date.parse(value)) &&
  new Date(value).toISOString().slice(0, 10) === value;

const knownMoney = (value: number | null): value is number =>
  value != null && Number.isFinite(value) && value >= 0;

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

/** Diagnostic only: the observed population may omit accounts. Never feed these into lender rules. */
export function observedMetadataProfiles(
  report: MetadataReport,
  accounts: readonly MetadataAccount[],
  reviews: readonly MetadataReview[],
  now = new Date(),
  fields: readonly PopulationField[] = [],
) {
  const date = report.report_date;
  return ["transunion", "experian", "equifax"].map((bureau) => {
    const rows = accounts.filter(
      (a) => a.report_id === report.id && a.client_id === report.client_id && a.bureau === bureau,
    );
    const confirmed = rows.filter((a) =>
      reviews.some(
        (v) =>
          v.id === a.id &&
          v.report_id === report.id &&
          v.client_id === report.client_id &&
          v.report_date === date,
      ),
    );
    const identities = rows.map((a) =>
      a.account_ref_last4 && /^\d{4}$/.test(a.account_ref_last4) && a.creditor.trim()
        ? a.creditor.trim().toLowerCase().replace(/\s+/g, " ") + "|" + a.account_ref_last4
        : null,
    );
    const allReviewed =
      Boolean(date && validDate(date) && Date.parse(date) <= now.getTime()) &&
      report.extraction_status === "verified" &&
      rows.length > 0 &&
      confirmed.length === rows.length &&
      rows.every((a) => !a.needs_review) &&
      identities.every(Boolean) &&
      new Set(identities).size === identities.length;
    const readCount = (key: string) => {
      const matches = fields.filter(
        (f) => f.report_id === report.id && f.bureau === bureau && f.field_key === key,
      );
      const field = matches[0];
      return matches.length === 1 &&
        field &&
        field.status === "verified" &&
        !field.needs_review &&
        field.confidence !== "low" &&
        field.source_page != null &&
        Number.isInteger(field.source_page) &&
        field.source_page >= 1 &&
        field.source_page <= 80 &&
        field.value != null &&
        Number.isInteger(field.value) &&
        field.value >= 0
        ? field.value
        : null;
    };
    const printedTotal = readCount("total_tradelines");
    const printedOpen = readCount("open_tradelines");
    const observedOpen = rows.every((a) => a.is_open != null)
      ? rows.filter((a) => a.is_open).length
      : null;
    const countReconciled =
      allReviewed &&
      printedTotal != null &&
      printedOpen != null &&
      printedTotal === rows.length &&
      printedOpen === observedOpen &&
      printedOpen <= printedTotal;
    const owned = rows.filter(
      (a) =>
        a.is_open === true &&
        a.account_type === "revolving" &&
        (a.ownership_status === "individual" || a.ownership_status === "joint"),
    );
    const scopeKnown = rows.every(
      (a) =>
        a.account_type != null &&
        (a.account_type !== "revolving" ||
          (a.is_open != null &&
            (!a.is_open ||
              ["individual", "joint", "authorized_user", "terminated"].includes(
                a.ownership_status ?? "",
              )))),
    );
    const moneyComplete =
      allReviewed &&
      scopeKnown &&
      owned.length > 0 &&
      owned.every((a) => knownMoney(a.balance) && knownMoney(a.credit_limit) && a.credit_limit > 0);
    const balance = moneyComplete ? owned.reduce((sum, a) => sum + a.balance!, 0) : null;
    const limit = moneyComplete ? owned.reduce((sum, a) => sum + a.credit_limit!, 0) : null;
    const datesKnown =
      allReviewed &&
      date != null &&
      rows.every((a) => validDate(a.opened_on) && a.opened_on! <= date);
    const ages = datesKnown && date ? rows.map((a) => ageMonths(a.opened_on!, date)) : [];
    const newCount = (months: number) =>
      datesKnown && date
        ? rows.filter((a) => a.opened_on! >= calendarMonthCutoff(date, months)).length
        : null;
    return {
      bureau,
      observed: rows.length,
      confirmed: confirmed.length,
      allReviewed,
      printedTotal,
      printedOpen,
      observedOpen,
      countReconciled,
      ownedBalance: balance,
      ownedLimit: limit,
      ownedUtilization: balance != null && limit ? (100 * balance) / limit : null,
      oldestMonths: ages.length ? Math.max(...ages) : null,
      averageMonths: ages.length
        ? Math.round(ages.reduce((sum, age) => sum + age, 0) / ages.length)
        : null,
      newAccounts3mo: newCount(3),
      newAccounts6mo: newCount(6),
      newAccounts12mo: newCount(12),
      newAccounts24mo: newCount(24),
      // Never equate an observed population with all lender-eligible accounts.
      populationComplete: false as const,
    };
  });
}

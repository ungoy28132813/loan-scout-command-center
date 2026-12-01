import { isOfficialProductUrl, researchIsStale, validHttpsUrl } from "./lender-research";
import { APP_STATUSES } from "@/lib/labels";

export type ApplicationMetricRow = {
  id: string;
  status: string;
  statusDate: string;
  isDemo: boolean;
  outcomeVerification?: string | null;
  outcomeVerifiedAt?: string | null;
};

export type StatusCounts = Record<(typeof APP_STATUSES)[number]["value"], number>;

const zeroCounts = (): StatusCounts => ({
  not_started: 0,
  submitted: 0,
  pending: 0,
  approved: 0,
  denied: 0,
});

export function monthlyApplicationMetrics(
  rows: ApplicationMetricRow[],
  month: string,
  now = new Date(),
) {
  if (!/^\d{4}-(0[1-9]|1[0-2])$/.test(month)) throw new Error("Month must use YYYY-MM format");
  const counts = zeroCounts();
  const verifiedCounts = zeroCounts();
  let total = 0;
  let verifiedTotal = 0;
  for (const row of rows) {
    const status = APP_STATUSES.find((item) => item.value === row.status)?.value;
    const statusTime = Date.parse(row.statusDate);
    if (
      row.isDemo ||
      !status ||
      !Number.isFinite(statusTime) ||
      !Number.isFinite(now.getTime()) ||
      statusTime > now.getTime() ||
      new Date(statusTime).toISOString().slice(0, 7) !== month
    )
      continue;
    counts[status] += 1;
    total += 1;
    const verifiedTime = Date.parse(row.outcomeVerifiedAt ?? "");
    if (
      row.outcomeVerification === "staff_verified" &&
      Number.isFinite(verifiedTime) &&
      verifiedTime >= statusTime &&
      verifiedTime <= now.getTime()
    ) {
      verifiedCounts[status] += 1;
      verifiedTotal += 1;
    }
  }
  return { month, counts, verifiedCounts, total, verifiedTotal };
}

export function shiftMonth(month: string, offset: number) {
  const match = /^(\d{4})-(0[1-9]|1[0-2])$/.exec(month);
  if (!match) throw new Error("Month must use YYYY-MM format");
  return new Date(Date.UTC(Number(match[1]), Number(match[2]) - 1 + offset, 1))
    .toISOString()
    .slice(0, 7);
}

export function hasVerifiedApplicationUrl(
  product: {
    official_url: string | null;
    application_url: string | null;
    application_url_source_url: string | null;
    application_url_verified_on: string | null;
  },
  now = new Date(),
) {
  if (
    !product.official_url ||
    !product.application_url ||
    !product.application_url_source_url ||
    !product.application_url_verified_on ||
    researchIsStale(product.application_url_verified_on, now) ||
    !validHttpsUrl(product.application_url) ||
    !validHttpsUrl(product.application_url_source_url) ||
    !isOfficialProductUrl(product.official_url, product.application_url) ||
    !isOfficialProductUrl(product.official_url, product.application_url_source_url)
  )
    return false;
  try {
    const url = new URL(product.application_url);
    const source = new URL(product.application_url_source_url);
    return (
      url.protocol === "https:" &&
      source.protocol === "https:" &&
      !url.username &&
      !url.password &&
      url.pathname !== "" &&
      url.pathname !== "/"
    );
  } catch {
    return false;
  }
}

export function guidanceItems(value: unknown): string[] {
  return Array.isArray(value)
    ? value.filter((item): item is string => typeof item === "string" && item.trim().length > 0)
    : [];
}

export function hasCurrentGuidance(
  source: string | null | undefined,
  checked: string | null | undefined,
  now = new Date(),
): boolean {
  return Boolean(source && checked && validHttpsUrl(source) && !researchIsStale(checked, now));
}

export function matchLinkAllowed(
  match: { product_id: string; goal_id: string | null },
  productId: string,
  goalId: string,
): boolean {
  return (
    productId !== "other" &&
    goalId !== "none" &&
    match.product_id === productId &&
    match.goal_id === goalId
  );
}

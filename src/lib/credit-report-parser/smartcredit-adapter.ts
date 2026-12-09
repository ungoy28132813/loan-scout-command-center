import {
  BUREAUS,
  type Bureau,
  type AccountMetadata,
  type AccountOwnership,
  type ExtractedField,
  type ExtractedScore,
  type ExtractedTradeline,
  type ParseResult,
} from "./types";
import { integer, money, sourceKey, type CoordinateReport } from "./coordinates";
import { calendarMonthCutoff, last4, maskSensitive, parseDate } from "./text";

import {
  accountPopulationReconciliation,
  bureauReportsTradeline,
  reportedAccountState,
} from "./account-population";

const monthStart = calendarMonthCutoff;

function parsePercent(s: string | null | undefined): number | null {
  if (!s) return null;
  const m = s.match(/^(\d+(?:\.\d+)?)\s*%$/);
  if (!m) return null;
  const n = Number(m[1]);
  return Number.isFinite(n) && n >= 0 && n <= 1000 ? n : null;
}

function mapAccountType(section: string, rawType: string | null): string | null {
  const combined = `${section} ${rawType ?? ""}`;
  if (/mortgage|real estate/i.test(combined)) return "mortgage";
  if (/auto/i.test(combined)) return "auto";
  if (/student|education/i.test(combined)) return "student";
  if (/revolv|credit card|charge card|line of credit/i.test(combined)) return "revolving";
  if (/installment/i.test(combined)) return "installment";
  if (/collection/i.test(combined)) return "other";
  return rawType ? "other" : null;
}

/**
 * Adapts a recognized SmartCredit CoordinateReport into Loan Scout's structured ParseResult.
 * Preserves strict safety invariants: models are never inferred, status is never auto-verified,
 * conflicting dates/values stay Unknown or flagged for review, and no raw PII is stored.
 */
export function coordinateToParseResult(
  rep: CoordinateReport,
  opts: { pageCount: number; truncated?: boolean },
): ParseResult {
  const warnings = [...rep.warnings];
  if (opts.truncated)
    warnings.push("Only the first 80 pages were read. Remaining pages need manual review.");
  const headerOrderIssue = rep.warnings.some((w) => /out of SmartCredit order/i.test(w));
  const summaryConflict = rep.warnings.some((w) => /Repeated summary values disagree/i.test(w));
  const accountConflict = rep.warnings.some((w) =>
    /Repeated account field values disagree/i.test(w),
  );
  const dateConflict = rep.warnings.some((w) => /Repeated report dates disagree/i.test(w));
  const locations = (key: string) => rep.sourceLocations?.[key] ?? [];
  const evidencePage = (key: string, fallback: number) => locations(key)[0]?.page ?? fallback;
  const evidenceSpan = (key: string) => {
    const spans = locations(key);
    const first = spans[0];
    return first
      ? `; PDF x=${first.x.toFixed(1)}, baseline y=${first.y.toFixed(1)} (${spans.length} spans)`
      : "";
  };

  const distinctDates = new Set(
    BUREAUS.map((b) => rep.personal.reportDate[b]).filter((d): d is string => Boolean(d)),
  );
  const reportDate =
    !dateConflict && distinctDates.size === 1 && BUREAUS.every((b) => rep.personal.reportDate[b])
      ? ([...distinctDates][0] ?? null)
      : null;
  if (distinctDates.size > 1)
    warnings.push(
      "Printed report dates disagree; the snapshot date and date-based calculations stay Unknown until staff review.",
    );

  const scores: ExtractedScore[] = [];
  for (const b of BUREAUS) {
    const value = rep.scores[b];
    if (value == null) continue;
    const scoreConflict = rep.warnings.some((w) =>
      w.includes(`Conflicting score readings for ${b}`),
    );
    const model = rep.scoreModel;
    const ok = Boolean(model) && !scoreConflict && !headerOrderIssue && !dateConflict;
    const key = sourceKey("scores", b);
    const page = evidencePage(key, rep.scorePage);
    scores.push({
      bureau: b,
      model,
      value,
      scoreDate: dateConflict ? null : (rep.personal.reportDate[b] ?? reportDate),
      page,
      confidence: ok ? "high" : "low",
      needsReview: !ok,
      evidence: `Auto: page ${page}, SmartCredit coordinate score grid${model ? "" : " — exact score model not stated"}${evidenceSpan(key)}`,
    });
  }
  if (!scores.length)
    warnings.push("No credit score with an identifiable bureau was found. Scores stay Unknown.");
  if (scores.some((s) => !s.model))
    warnings.push(
      "Some scores did not state their exact model; they are saved for review but not used in matching.",
    );

  const fields: ExtractedField[] = [];
  const pushSummaryInt = (rowName: string, key: string, requireLocation = false) => {
    const row = rep.summary[rowName];
    if (!row) return;
    for (const b of BUREAUS) {
      const locationKey = sourceKey("summary", b, rowName);
      if (requireLocation && !locations(locationKey).length) continue;
      const page = evidencePage(locationKey, rep.summaryPages[rowName] ?? 1);
      const value = integer(row[b]);
      if (value == null || value < 0) continue;
      fields.push({
        bureau: b,
        key,
        value,
        page,
        confidence: summaryConflict || headerOrderIssue ? "low" : "high",
        needsReview: summaryConflict || headerOrderIssue,
        evidence: `Auto: page ${page}, SmartCredit "${rowName}" summary row${evidenceSpan(locationKey)}`,
      });
    }
  };
  pushSummaryInt("Total Accounts", "total_tradelines", true);
  pushSummaryInt("Open Accounts", "open_tradelines");
  pushSummaryInt("Delinquent", "delinquent_accounts_count");
  pushSummaryInt("Collections", "collections_count", true);
  pushSummaryInt("Collection Accounts", "collections_count", true);
  pushSummaryInt("Charge-Offs", "chargeoffs_count", true);
  pushSummaryInt("Charged-Off Accounts", "chargeoffs_count", true);
  pushSummaryInt("Inquiries (2 Years)", "inquiries_24mo");

  // Aliases can coexist. Keep one reading only when their values agree; a
  // conflict is flagged rather than resolved by choosing the favorable count.
  for (const b of BUREAUS) {
    for (const key of ["collections_count", "chargeoffs_count"]) {
      const matches = fields.filter((field) => field.bureau === b && field.key === key);
      if (matches.length < 2) continue;
      const first = matches[0]!;
      if (matches.some((field) => field.value !== first.value)) {
        first.needsReview = true;
        first.confidence = "low";
        warnings.push("Repeated adverse-account summary values disagree; review required.");
      }
      for (const duplicate of matches.slice(1)) fields.splice(fields.indexOf(duplicate), 1);
    }
  }

  const utilRow = rep.summary["Revolving Utilization"];
  if (utilRow) {
    for (const b of BUREAUS) {
      const locationKey = sourceKey("summary", b, "Revolving Utilization");
      const page = evidencePage(locationKey, rep.summaryPages["Revolving Utilization"] ?? 1);
      const value = parsePercent(utilRow[b]);
      if (value == null) continue;
      fields.push({
        bureau: b,
        key: "utilization_pct",
        value,
        page,
        confidence: headerOrderIssue || summaryConflict ? "low" : "high",
        needsReview: headerOrderIssue || summaryConflict,
        evidence: `Auto: page ${page}, SmartCredit printed revolving utilization${evidenceSpan(locationKey)}`,
      });
    }
  }

  // Dated inquiry lookback windows (30d, 3mo, 6mo, 12mo) + cross-check with printed 24mo total
  if (reportDate && (rep.inquiries.length > 0 || rep.inquiryAudit.pass)) {
    const validInq = rep.inquiries.filter((q) => q.date <= reportDate);
    if (validInq.length < rep.inquiries.length)
      warnings.push("Inquiry dates after the report date were excluded from lookback counts.");
    if (validInq.length > 0)
      warnings.push(
        "Dated inquiry entries were counted individually; possible duplicate names or dates were not removed.",
      );
    const windows = [
      { key: "inquiries_30d", start: monthStart(reportDate, 0), days: 30 },
      { key: "inquiries_3mo", start: monthStart(reportDate, 3) },
      { key: "inquiries_6mo", start: monthStart(reportDate, 6) },
      { key: "inquiries_12mo", start: monthStart(reportDate, 12) },
    ];
    const reportMs = new Date(`${reportDate}T00:00:00Z`).getTime();
    const cutoff24 = monthStart(reportDate, 24);
    for (const b of BUREAUS) {
      const own = validInq.filter((q) => q.bureau === b);
      const expected24 = rep.inquiryAudit.expected[b];
      const count24 = own.filter((q) => q.date >= cutoff24).length;
      const zeroGuaranteed = expected24 === 0 && own.length === 0 && rep.inquiryAudit.pass;
      if (!own.length && !zeroGuaranteed) continue;
      const firstPage = own.length
        ? Math.min(...own.map((q) => q.page))
        : (rep.summaryPages["Inquiries (2 Years)"] ?? 1);
      const bureauMismatch =
        rep.inquiryAudit.mismatches.includes(b) || (expected24 != null && expected24 !== count24);
      if (bureauMismatch) {
        const existing24 = fields.find((f) => f.bureau === b && f.key === "inquiries_24mo");
        if (existing24) {
          existing24.needsReview = true;
          existing24.confidence = "low";
        }
      }
      for (const w of windows) {
        const startMs = w.days ? reportMs - w.days * 86_400_000 : null;
        const value = own.filter((q) =>
          w.days ? new Date(`${q.date}T00:00:00Z`).getTime() >= startMs! : q.date >= w.start,
        ).length;
        fields.push({
          bureau: b,
          key: w.key,
          value,
          page: firstPage,
          confidence: zeroGuaranteed ? "high" : bureauMismatch ? "low" : "medium",
          needsReview: !zeroGuaranteed,
          evidence: `Auto: page ${firstPage}, SmartCredit dated inquiry listing (${own.length} entries)`,
        });
      }
    }
  } else if (rep.inquiries.length > 0 && !reportDate) {
    warnings.push(
      "Dated inquiries were found, but the report date is Unknown; lookback counts were not calculated.",
    );
  }

  // Tradelines (each block preserved distinctly; never merged by masked prefix)
  const tradelines: ExtractedTradeline[] = [];
  const population = accountPopulationReconciliation(rep);
  const accountCountMismatch = new Set(
    population.filter((row) => row.mismatch).map((row) => row.bureau),
  );
  if (accountCountMismatch.size)
    warnings.push(
      "Account blocks do not reconcile with printed total/open/closed counts; affected accounts require review.",
    );
  for (const row of population) {
    if (row.mismatch && row.total != null)
      warnings.push(
        `${row.bureau}: printed total ${row.total}, observed detailed accounts ${row.observedTotal}; obtain a complete report if the counts differ.`,
      );
  }
  for (const row of population) {
    if (row.populationIssue === "missing_detail")
      warnings.push(
        `${row.bureau}: ${row.total! - row.observedTotal} account detail block(s) missing. Re-export the complete PDF; no missing accounts are inferred.`,
      );
    if (row.populationIssue === "excess_detail")
      warnings.push(
        `${row.bureau}: ${row.observedTotal - row.total!} extra account detail block(s). Review duplicates or summary discrepancies before accepting.`,
      );
    if (row.populationIssue === "status_or_summary_conflict")
      warnings.push(
        `${row.bureau}: account status or summary counts conflict; do not change account states to force agreement.`,
      );
  }
  const paymentCells = rep.tradelines.flatMap((tl) =>
    BUREAUS.flatMap((b) => tl.paymentHistory2Years[b] ?? []),
  );
  const paymentCellsClassified = paymentCells.filter((cell) => cell.status !== null).length;
  let paymentConflict = false;
  for (const [idx, tl] of rep.tradelines.entries()) {
    const creditor = maskSensitive(tl.creditor).slice(0, 80);
    if (!creditor) continue;
    for (const b of BUREAUS) {
      if (!bureauReportsTradeline(tl, b)) continue;
      const statusTxt =
        tl.fields["Account Status"]?.[b] ?? tl.fields["Account Rating"]?.[b] ?? null;
      const payStatus = tl.fields["Payment Status"]?.[b] ?? null;
      const typeTxt = tl.fields["Account Type"]?.[b] ?? null;
      const late = tl.daysLate[b];
      const lateCount =
        late && late.d30 != null && late.d60 != null && late.d90 != null
          ? late.d30 + late.d60 + late.d90
          : null;
      const balance = money(tl.fields["Balance Owed"]?.[b]);
      const creditLimit = money(tl.fields["Credit Limit"]?.[b]);
      const isOpen = reportedAccountState(tl, b);
      const isCollection =
        /^collections?/i.test(tl.section) ||
        /collection/i.test(`${payStatus ?? ""} ${typeTxt ?? ""}`);
      const isChargeoff = /charge.?o(?:ff|!)/i.test(`${payStatus ?? ""} ${statusTxt ?? ""}`);
      const gridLate = (tl.paymentHistory2Years[b] ?? []).some(
        (cell) =>
          cell.status === "30" ||
          cell.status === "60" ||
          cell.status === "90" ||
          cell.status === "CO",
      );
      const gridConflicts = gridLate && (lateCount === null || lateCount === 0);
      paymentConflict ||= gridConflicts;
      const metadata: AccountMetadata = {
        ownership: null,
        openedOn: null,
        reportedOn: null,
        ownershipPage: null,
        openedPage: null,
        reportedPage: null,
      };
      if (
        !headerOrderIssue &&
        !accountConflict &&
        !dateConflict &&
        !accountCountMismatch.has(b) &&
        !opts.truncated
      ) {
        const pageFor = (label: string) => {
          const pages = new Set(
            locations(sourceKey("accounts", idx + 1, b, label)).map((span) => span.page),
          );
          const page = [...pages][0];
          return pages.size === 1 && page != null && page >= 1 && page <= opts.pageCount
            ? page
            : null;
        };
        const rawOwnership = tl.fields["Account Description"]?.[b]?.trim().toLowerCase();
        const ownerMap: Record<string, AccountOwnership> = {
          individual: "individual",
          joint: "joint",
          "authorized user": "authorized_user",
          terminated: "terminated",
        };
        const owner =
          rawOwnership && Object.hasOwn(ownerMap, rawOwnership) ? ownerMap[rawOwnership] : null;
        const ownershipPage = pageFor("Account Description");
        if (owner && ownershipPage) {
          metadata.ownership = owner;
          metadata.ownershipPage = ownershipPage;
        }
        const highBalance = money(tl.fields["High Balance"]?.[b]);
        const highBalancePage = pageFor("High Balance");
        if (
          /^(?:unsecured(?: personal)? loan|signature loan)$/i.test(typeTxt?.trim() ?? "") &&
          highBalance != null &&
          highBalance > 0 &&
          highBalancePage != null
        ) {
          metadata.unsecuredLoanHighBalance = highBalance;
          metadata.unsecuredLoanHighBalancePage = highBalancePage;
        }
        const snapshot = reportDate;
        const readDate = (label: string) => {
          const raw = tl.fields[label]?.[b]?.trim();
          const page = pageFor(label);
          const date = raw && /^\d{1,2}\/\d{1,2}\/\d{4}$/.test(raw) ? parseDate(raw) : null;
          return date && snapshot && date <= snapshot && page ? { date, page } : null;
        };
        const opened = readDate("Date Opened");
        const reported = readDate("Date Reported");
        if (!(opened && reported && opened.date > reported.date)) {
          metadata.openedOn = opened?.date ?? null;
          metadata.openedPage = opened?.page ?? null;
          metadata.reportedOn = reported?.date ?? null;
          metadata.reportedPage = reported?.page ?? null;
        }
      }
      // A missing account population is not a reason to erase individually
      // observed limits from a strictly advisory, browser-local scenario.
      // Keep the ordinary metadata and needsReview checks unchanged.
      const explicitLocation = (label: string) => {
        const spans = locations(sourceKey("accounts", idx + 1, b, label));
        const pages = new Set(spans.map((span) => span.page));
        const page = spans[0]?.page;
        return pages.size === 1 && page != null && page >= 1 && page <= opts.pageCount;
      };
      const partialPlanningLimit =
        accountCountMismatch.has(b) &&
        !headerOrderIssue &&
        !summaryConflict &&
        !accountConflict &&
        !dateConflict &&
        !opts.truncated &&
        !gridConflicts &&
        !isCollection &&
        !isChargeoff &&
        isOpen === true &&
        tl.fields["Account Description"]?.[b]?.trim().toLowerCase() === "individual" &&
        /^(?:credit card|flexible spending credit card|charge card|line of credit)$/i.test(
          typeTxt?.trim() ?? "",
        ) &&
        creditLimit != null &&
        creditLimit > 0 &&
        ["Account Description", "Account Type", "Account Status", "Credit Limit"].every(
          explicitLocation,
        )
          ? creditLimit
          : undefined;
      tradelines.push({
        ...(partialPlanningLimit != null ? { partialPlanningLimit } : {}),
        bureau: b,
        metadata,
        creditor,
        last4: last4(tl.fields["Account Number"]?.[b]),
        accountType: mapAccountType(tl.section, typeTxt),
        balance,
        creditLimit,
        isOpen,
        lateCount,
        isCollection,
        isChargeoff,
        reconcileKey: `blk:${idx}`,
        page: tl.page,
        needsReview:
          headerOrderIssue ||
          accountCountMismatch.has(b) ||
          accountConflict ||
          gridConflicts ||
          isOpen == null,
      });
    }
  }

  if (paymentConflict)
    warnings.push(
      "Payment-grid colors conflict with missing or zero late-count fields; affected accounts require review.",
    );

  const detected = new Set<Bureau>();
  scores.forEach((s) => detected.add(s.bureau));
  fields.forEach((f) => detected.add(f.bureau));
  tradelines.forEach((t) => detected.add(t.bureau));
  const bureausDetected = BUREAUS.filter((b) => detected.has(b));
  const reportType: ParseResult["reportType"] =
    bureausDetected.length === 3
      ? "tri_merge"
      : bureausDetected.length === 1
        ? (bureausDetected[0] ?? "unknown")
        : "unknown";
  const anything = scores.length + fields.length + tradelines.length > 0;
  const review =
    scores.some((s) => s.needsReview) ||
    fields.some((f) => f.needsReview) ||
    tradelines.some((t) => t.needsReview);
  const status: ParseResult["status"] = !anything
    ? "awaiting_manual_entry"
    : review || warnings.length > 1 || opts.truncated
      ? "partial"
      : "complete_unverified";

  return {
    parserVersion: rep.parserVersion,
    provider: "smartcredit",
    bureausDetected,
    reportType,
    reportDate,
    pageCount: opts.pageCount,
    hasTextLayer: true,
    ocrUsed: false,
    scores,
    fields,
    tradelines,
    warnings: [...new Set(warnings)].map(maskSensitive),
    status,
    diagnostics: {
      layout: rep.variant === "ultra_4k_3b" ? "ultra_4k_3b" : "classic_3b",
      accountBlocks: rep.tradelines.length,
      accountPopulation: population.map((row) => ({
        bureau: row.bureau,
        printedTotal: row.total,
        observedTotal: row.observedTotal,
        mismatch: row.mismatch,
      })),
      inquiryEntries: rep.inquiries.length,
      inquiriesReconciled: rep.inquiryAudit.pass,
      paymentCells: paymentCells.length,
      paymentCellsClassified,
    },
  };
}

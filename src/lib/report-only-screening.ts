import {
  evaluateCatalogProduct,
  type Bureau,
  type Facts,
  type PendingResearchCandidate,
  type Rule,
} from "./match-engine";
import { selectReportFacts, type FactField, type FactReport } from "./report-facts";

const productTypes = new Set([
  "credit_card",
  "business_credit_card",
  "personal_loan",
  "business_loan",
  "business_line_of_credit",
]);

export function latestTriMerge(reports: FactReport[], now: Date): FactReport {
  const candidates = reports.filter((report) => report.report_type === "tri_merge");
  if (!candidates.length) throw new Error("Upload a tri-merge credit report first.");
  for (const report of candidates) {
    const date = report.report_date ?? "";
    const time = Date.parse(date);
    if (
      !/^\d{4}-\d{2}-\d{2}$/.test(date) ||
      !Number.isFinite(time) ||
      time > now.getTime() ||
      new Date(time).toISOString().slice(0, 10) !== date
    )
      throw new Error("A tri-merge report has an invalid date. Resolve it before screening.");
  }
  const latest = Math.max(...candidates.map((report) => Date.parse(report.report_date!)));
  const current = candidates.filter((report) => Date.parse(report.report_date!) === latest);
  if (current.length !== 1)
    throw new Error("Multiple tri-merge reports have the latest date. Reconcile them before screening.");
  const report = current[0]!;
  if (report.extraction_status !== "verified")
    throw new Error("The latest tri-merge report requires staff verification before screening.");
  return report;
}

export function triMergeFacts(
  report: FactReport,
  fields: FactField[],
  attestedOwnedUtilization: Partial<Record<Bureau, number>>,
  now: Date,
): Facts {
  latestTriMerge([report], now);
  const selected = selectReportFacts(
    [report],
    fields.filter((row) => row.report_id === report.id),
    now,
  );
  const warnings = [...selected.criticalWarnings];
  for (const bureau of ["transunion", "experian", "equifax"] as const) {
    if (!selected.scores.some((score) => score.bureau === bureau && score.value != null))
      warnings.push(`${bureau}: no verified score with an exact model in this report.`);
  }
  return {
    scores: selected.scores,
    bureau: selected.bureau,
    attestedOwnedUtilization,
    answers: {},
    answerTexts: {},
    answerMeta: {},
    applicationMode: "unknown",
    criticalWarnings: warnings,
  };
}

export function screenReportProducts<
  T extends { id: string; product_type: string; research_status: string | null },
>(
  products: T[],
  rules: Rule[],
  facts: Facts,
  now: Date,
  research: readonly PendingResearchCandidate[],
) {
  // Defense in depth: never allow caller-supplied non-report answers or application mode.
  const reportOnly: Facts = {
    scores: facts.scores,
    bureau: facts.bureau,
    attestedOwnedUtilization: facts.attestedOwnedUtilization,
    answers: {},
    answerTexts: {},
    answerMeta: {},
    applicationMode: "unknown",
    criticalWarnings: facts.criticalWarnings,
  };
  return products
    .filter((product) => productTypes.has(product.product_type))
    .map((product) => {
      const evaluation = evaluateCatalogProduct(product, rules, reportOnly, "strict", now, research);
      const passes = evaluation.conditions.filter((condition) => condition.outcome === "pass").length;
      const failures = evaluation.conditions.filter(
        (condition) => condition.outcome === "fail",
      ).length;
      const unknowns = evaluation.conditions.filter(
        (condition) => condition.outcome === "unknown",
      ).length;
      const group = failures > 0 ? 2 : passes > 0 ? 0 : 1;
      // This is a diagnostic grouping, not eligibility, an approval score or a recommendation.
      const pending = new Set(
        research
          .filter(
            (candidate) =>
              candidate.product_id === product.id &&
              candidate.review_status === "pending" &&
              candidate.evidence_status === "primary_source_pending_owner",
          )
          .map((candidate) => candidate.id),
      ).size;
      return {
        product,
        conditions: evaluation.conditions,
        passes,
        failures,
        unknowns,
        group,
        pending,
      };
    })
    .sort((a, b) => a.group - b.group || a.product.id.localeCompare(b.product.id));
}

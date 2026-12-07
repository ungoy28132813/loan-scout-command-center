import {
  evaluateCatalogProduct,
  type Bureau,
  type Condition,
  type Facts,
  type PendingResearchCandidate,
  type Rule,
} from "./match-engine";
import { selectReportFacts, type FactField, type FactReport } from "./report-facts";
import { reconcileReportFacts } from "./report-fact-integrity";

const productTypes = new Set([
  "credit_card",
  "business_credit_card",
  "personal_loan",
  "business_loan",
  "business_line_of_credit",
  "personal_line_of_credit",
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
    throw new Error(
      "Multiple tri-merge reports have the latest date. Reconcile them before screening.",
    );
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
  return reconcileReportFacts({
    scores: selected.scores,
    bureau: selected.bureau,
    attestedOwnedUtilization,
    answers: {},
    answerTexts: {},
    answerMeta: {},
    applicationMode: "unknown",
    criticalWarnings: warnings,
  });
}

// Count each distinct report-derived credit area once, regardless of the number
// of bureau variants, lookback windows, thresholds or supporting citations.
const creditAreaByRule = new Map([
  ["min_score", "Credit score"],
  ["max_utilization_pct", "Utilization"],
  ["max_inquiries", "Inquiries"],
  ["min_open_tradelines", "Credit depth"],
  ["min_months_since_bankruptcy", "Bankruptcy"],
  ["max_late_payments", "Payment history"],
  ["max_delinquent_accounts", "Payment history"],
  ["max_collections", "Collections"],
  ["max_chargeoffs", "Charge-offs"],
]);
const creditAreas = [...new Set(creditAreaByRule.values())];

export function creditCompatibility(conditions: readonly Condition[]) {
  const met: string[] = [];
  const partial: string[] = [];
  const unknown: string[] = [];
  const unmet: string[] = [];
  const notDocumented: string[] = [];
  const outcomes = new Map<string, Set<Condition["outcome"]>>();
  for (const condition of conditions) {
    if (condition.source_tier !== "verified_primary") continue;
    const area = creditAreaByRule.get(condition.rule_key);
    if (!area) continue;
    const observed = outcomes.get(area) ?? new Set<Condition["outcome"]>();
    observed.add(condition.stale ? "unknown" : condition.outcome);
    outcomes.set(area, observed);
  }
  for (const area of creditAreas) {
    const observed = outcomes.get(area);
    if (!observed) notDocumented.push(area);
    else if (observed.has("fail")) unmet.push(area);
    else if (observed.has("pass") && observed.has("unknown")) partial.push(area);
    else if (observed.has("pass")) met.push(area);
    else unknown.push(area);
  }
  const group = unmet.length ? 3 : partial.length ? 1 : met.length ? 0 : 2;
  return { group, met, partial, unknown, unmet, notDocumented };
}

type CreditCompatibility = ReturnType<typeof creditCompatibility>;

export const coreCreditAreas = ["Credit score", "Collections", "Charge-offs"] as const;
export const isCoreCreditRule = (key: string) =>
  ["min_score", "max_collections", "max_chargeoffs"].includes(key);

/** Narrow only the report screening view, never the full underwriting decision. */
export function coreCreditCompatibility(compatibility: CreditCompatibility): CreditCompatibility {
  const areas = new Set<string>(coreCreditAreas);
  const met = compatibility.met.filter((area) => areas.has(area));
  const partial = compatibility.partial.filter((area) => areas.has(area));
  const unknown = compatibility.unknown.filter((area) => areas.has(area));
  const unmet = compatibility.unmet.filter((area) => areas.has(area));
  const represented = new Set([...met, ...partial, ...unknown, ...unmet]);
  const notDocumented = coreCreditAreas.filter((area) => !represented.has(area));
  const group = unmet.length ? 3 : partial.length ? 1 : met.length ? 0 : 2;
  return { group, met, partial, unknown, unmet, notDocumented };
}

/** Ordinal evidence ranking, never an approval likelihood or eligibility score. */
export function compareCreditCompatibility(a: CreditCompatibility, b: CreditCompatibility) {
  return (\n    a.group - b.group ||\n    (a.group === 0 ? b.met.length - a.met.length : 0) ||\n    (a.group === 1 ? b.met.length - a.met.length : 0)\n  );
}

export function screenReportProducts<
  T extends { id: string; product_type: string; research_status: string | null },
>(
  products: T[],
  rules: Rule[],
  facts: Facts,
  now: Date,
  research: readonly PendingResearchCandidate[],
  scenario: "unknown" | "individual" = "unknown",
) {
  // Only an explicitly labeled hypothetical scenario may set application mode.
  // Never inherit caller-supplied answers or application mode.
  const reportOnly: Facts = {
    scores: facts.scores,
    bureau: facts.bureau,
    attestedOwnedUtilization: facts.attestedOwnedUtilization ?? {},
    answers: {},
    answerTexts: {},
    answerMeta: {},
    applicationMode: scenario,
    criticalWarnings: facts.criticalWarnings,
  };
  const rulesByProduct = new Map<string, Rule[]>();
  for (const rule of rules) {
    if (!rule.product_id || rule.source_tier !== "verified_primary") continue;
    if (scenario === "individual" && rule.application_mode === "joint") continue;
    const bucket = rulesByProduct.get(rule.product_id) ?? [];
    bucket.push(rule);
    rulesByProduct.set(rule.product_id, bucket);
  }
  const researchByProduct = new Map<string, PendingResearchCandidate[]>();
  for (const candidate of research) {
    if (
      candidate.review_status !== "pending" ||
      candidate.evidence_status !== "primary_source_pending_owner"
    )
      continue;
    const bucket = researchByProduct.get(candidate.product_id) ?? [];
    bucket.push(candidate);
    researchByProduct.set(candidate.product_id, bucket);
  }
  return products
    .map((product) => {
      const supported = productTypes.has(product.product_type);
      const pendingResearch = researchByProduct.get(product.id) ?? [];
      const evaluation = evaluateCatalogProduct(
        product,
        supported ? (rulesByProduct.get(product.id) ?? []) : [],
        reportOnly,
        "strict",
        now,
        pendingResearch,
      );
      const conditions = evaluation.conditions.map((condition) =>
        condition.stale && condition.outcome !== "unknown"
          ? { ...condition, outcome: "unknown" as const }
          : condition,
      );
      const passes = conditions.filter((condition) => condition.outcome === "pass").length;
      const failures = conditions.filter((condition) => condition.outcome === "fail").length;
      const unknowns = conditions.filter((condition) => condition.outcome === "unknown").length;
      const compatibility = creditCompatibility(conditions);
      const pending = new Set(pendingResearch.map((candidate) => candidate.id)).size;
      // A row is a screening disposition, never an approval. Unknown and unsupported
      // products stay in the inventory instead of disappearing or gaining a score.
      const manualReviewReason = !supported
        ? "This product type needs product-specific manual review; no report rule is applied."
        : conditions.length === 0
          ? "No owner-approved primary rules are available for this exact product."
          : evaluation.status === "needs_review" || unknowns > 0
            ? "Some required facts or product requirements remain unresolved."
            : null;
      return {
        product,
        conditions,
        passes,
        failures,
        unknowns,
        compatibility,
        pending,
        manualReviewReason,
        screeningSupported: supported,
      };
    })
    .sort(
      (a, b) =>
        compareCreditCompatibility(a.compatibility, b.compatibility) ||
        a.product.id.localeCompare(b.product.id),
    );
}

import type { ParseResult } from "./credit-report-parser/types";
import { type Facts, type Rule, sameScoreModel } from "./match-engine";
import { reconcileReportFacts } from "./report-fact-integrity";
import { screenReportProducts, coreCreditCompatibility } from "./report-only-screening";
import { reportCreditProfile } from "./report-credit-profile";
import { reportFundingEvidence, storedFundingReference } from "./report-funding-evidence";
import {
  storedCreditReference,
  storedReferenceFreshness,
  storedTypicalFicoReference,
} from "./stored-credit-reference";
import type { StoredResearchCandidate } from "./pending-research";
import { evidencePriority, orderEvidence } from "./evidence-priority";
import { guidanceReasons, hasScoreReferenceConflict } from "./recommendation-shortlist";
import { reportPlanningRange } from "./report-planning-range";
import { researchPlanning } from "./research-planning";
import { cardPlanningContext } from "./card-planning-context";
import { noncardPlanningContext } from "./noncard-planning-context";
import { productPreparationPlan } from "./preparation-plan";
import { unknownModelScoreReferences } from "./report-score-exploration";

export type QuickProduct = {
  id: string;
  name: string;
  product_type: string;
  research_status: string | null;
  lenders: { name: string } | null;
  amount_kind: string;
  published_min_amount: number | null;
  published_max_amount: number | null;
  official_url: string | null;
  source_verified_on: string | null;
};

/** Browser-local provisional readings only. Never mark extracted fields staff verified. */
export function provisionalReportFacts(report: ParseResult, now: Date): Facts {
  const facts: Facts = {
    scores: [],
    bureau: {},
    answers: {},
    applicationMode: "unknown",
    criticalWarnings: [],
  };
  const date = report.reportDate;
  if (
    !date ||
    !/^\d{4}-\d{2}-\d{2}$/.test(date) ||
    !Number.isFinite(Date.parse(date)) ||
    new Date(date).toISOString().slice(0, 10) !== date ||
    Date.parse(date) > now.getTime() ||
    ["unreadable", "awaiting_manual_entry"].includes(report.status) ||
    report.diagnostics?.geometryRetry === "conflict"
  ) {
    facts.criticalWarnings.push("No reliable dated report readings available for comparison.");
    return facts;
  }
  for (const score of report.scores) {
    if (!score.model || score.needsReview || score.confidence === "low") continue;
    const readings = report.scores.filter(
      (s) => s.bureau === score.bureau && s.model && sameScoreModel(s.model, score.model!),
    );
    if (
      readings.some((s) => s.needsReview || s.confidence === "low" || s.value !== score.value) ||
      !Number.isInteger(score.value) ||
      score.value <= 0 ||
      score.value > 1000
    )
      continue;
    if (
      !facts.scores.some((s) => s.bureau === score.bureau && sameScoreModel(s.model, score.model!))
    ) {
      facts.scores.push({ bureau: score.bureau, model: score.model, value: score.value });
    }
  }
  for (const field of report.fields) {
    const readings = report.fields.filter((f) => f.bureau === field.bureau && f.key === field.key);
    if (
      readings.some((f) => f.needsReview || f.confidence === "low" || f.value !== field.value) ||
      !Number.isFinite(field.value) ||
      field.value < 0
    )
      continue;
    const values = facts.bureau[field.bureau] ?? {};
    values[field.key] = field.value;
    facts.bureau[field.bureau] = values;
  }
  if (report.scores.some((s) => !s.model))
    facts.criticalWarnings.push(
      "The report does not identify every score model; model-specific comparisons remain unknown.",
    );
  return reconcileReportFacts(facts);
}

/** Only positive comparisons can rank. Missing information is not a rejection.
 * A report-only preview is not a verified match run or an offer.
 */
export function quickReportRecommendations(
  report: ParseResult,
  products: QuickProduct[],
  rules: Rule[],
  research: StoredResearchCandidate[],
  now: Date,
  scenario: "unknown" | "individual" = "unknown",
) {
  const facts = provisionalReportFacts(report, now);
  const profiles = reportCreditProfile(facts);
  const rows = screenReportProducts(products, rules, facts, now, research, scenario).map((row) => {
    const notes = research.filter(
      (c) => c.product_id === row.product.id && c.review_status === "kept_as_note",
    );
    const communityObservations = orderEvidence(
      research.filter(
        (c) =>
          c.product_id === row.product.id &&
          ["pending", "kept_as_note"].includes(c.review_status) &&
          evidencePriority(c).community &&
          evidencePriority(c).priority > 0,
      ),
    );
    const currentNotes = notes.filter(
      (c) =>
        !evidencePriority(c).community &&
        storedReferenceFreshness(c, now) === "within_review_window",
    );
    // Approved guarantee evidence can support a historical planning proxy even
    // when the research queue has no duplicate kept-as-note record.
    const planningNotes = [
      ...currentNotes,
      ...research.filter(
        (c) =>
          c.product_id === row.product.id &&
          c.review_status === "approved_active" &&
          c.evidence_status === "primary_source_pending_owner" &&
          c.representable &&
          c.rule_key === "requires_personal_guarantee" &&
          Number(c.threshold) === 1 &&
          storedReferenceFreshness(c, now) === "within_review_window" &&
          rules.some(
            (rule) =>
              rule.product_id === c.product_id &&
              rule.source_tier === "verified_primary" &&
              rule.rule_key === c.rule_key &&
              Number(rule.threshold) === 1 &&
              rule.source_url === c.source_url,
          ),
      ),
    ];
    const storedReferences = currentNotes.flatMap((candidate) => {
      const reference =
        storedCreditReference(candidate, profiles, now) ??
        storedTypicalFicoReference(candidate, profiles, now);
      return reference ? [reference] : [];
    });
    const referenceConflict = hasScoreReferenceConflict(storedReferences);
    const reasons = referenceConflict ? [] : guidanceReasons({ ...row, storedReferences });
    const core = coreCreditCompatibility(row.compatibility);
    const modelUnknownReasons =
      row.screeningSupported && row.failures === 0 && !referenceConflict && reasons.length === 0
        ? unknownModelScoreReferences(report, currentNotes, now)
        : [];
    const publishedMinimum = reasons.some((reason) => reason.startsWith("Stored minimum-score"));
    const tier =
      row.failures > 0
        ? 3
        : row.screeningSupported &&
            row.compatibility.group === 0 &&
            !referenceConflict &&
            core.met.length > 0
          ? 0
          : row.screeningSupported && reasons.length > 0 && row.compatibility.group !== 1
            ? 1
            : 2;
    const relevantNotes = currentNotes.filter((n) =>
      /\b(?:fico|credit score|collections?|charge.off[s]?)\b/i.test(n.criterion),
    );
    const planningRange = reportPlanningRange(
      report,
      row.product,
      now,
      row.failures > 0 || referenceConflict,
      planningNotes,
    );
    return {
      ...row,
      tier,
      core,
      reasons,
      relevantNotes,
      communityObservations,
      modelUnknownReasons,
      referenceConflict,
      publishedMinimum,
      planningRange,
      researchPlanning: researchPlanning(
        row.product,
        planningRange,
        now,
        row.failures > 0 || referenceConflict,
      ),
      cardPlanning: cardPlanningContext(
        row.product,
        planningRange,
        now,
        row.failures > 0 || referenceConflict,
        currentNotes,
      ),
      noncardPlanning: noncardPlanningContext(
        row.product,
        planningRange,
        now,
        row.failures > 0 || referenceConflict,
        currentNotes,
      ),
      preparationPlan: productPreparationPlan(row.product.id, research, now),
      researchCount: notes.length,
      funding: reportFundingEvidence(row.product, now),
      storedFunding: storedFundingReference(row.product, now),
    };
  });
  rows.sort(
    (a, b) =>
      a.tier - b.tier ||
      (a.tier === 0 ? b.core.met.length - a.core.met.length : 0) ||
      (a.tier === 0 ? b.compatibility.met.length - a.compatibility.met.length : 0) ||
      (a.tier === 0 ? a.unknowns - b.unknowns : 0) ||
      (a.tier === 1 ? Number(b.publishedMinimum) - Number(a.publishedMinimum) : 0) ||
      (a.tier === 2
        ? Number(b.modelUnknownReasons.length > 0) - Number(a.modelUnknownReasons.length > 0)
        : 0) ||
      (a.tier === 2 ? Number(a.referenceConflict) - Number(b.referenceConflict) : 0) ||
      b.researchPlanning.priority - a.researchPlanning.priority ||
      (a.product.lenders?.name ?? "").localeCompare(b.product.lenders?.name ?? "") ||
      a.product.name.localeCompare(b.product.name) ||
      a.product.id.localeCompare(b.product.id),
  );
  return { rows, facts };
}

import type { ParseResult } from "./credit-report-parser/types";
import type { StoredResearchCandidate } from "./pending-research";
import { storedReferenceFreshness } from "./stored-credit-reference";

/** Numeric sensitivity only. Never passes a lender rule or identifies a score model. */
export function unknownModelScoreReferences(
  report: ParseResult,
  notes: readonly StoredResearchCandidate[],
  now: Date,
): string[] {
  if (
    !report.reportDate ||
    !/^\d{4}-\d{2}-\d{2}$/.test(report.reportDate) ||
    !Number.isFinite(Date.parse(report.reportDate)) ||
    new Date(report.reportDate).toISOString().slice(0, 10) !== report.reportDate ||
    Date.parse(report.reportDate) > now.getTime() ||
    now.getTime() - Date.parse(report.reportDate) > 90 * 86_400_000 ||
    report.ocrUsed ||
    !report.hasTextLayer ||
    report.diagnostics?.geometryRetry === "conflict" ||
    !report.diagnostics ||
    ["unreadable", "awaiting_manual_entry"].includes(report.status) ||
    report.warnings.some((warning) =>
      /conflict|disagree|out of SmartCredit order|truncated/i.test(warning),
    )
  )
    return [];
  const scores = report.scores;
  if (
    !scores.length ||
    scores.some(
      (score) =>
        score.model != null ||
        !score.evidence.includes("exact score model not stated") ||
        !Number.isInteger(score.value) ||
        score.value < 300 ||
        score.value > 850 ||
        score.scoreDate !== report.reportDate,
    ) ||
    new Set(scores.map((score) => score.bureau)).size !== scores.length
  )
    return [];

  const minimum = Math.min(...scores.map((score) => score.value));
  const reasons: string[] = [];
  for (const note of notes) {
    if (
      note.review_status !== "kept_as_note" ||
      note.evidence_status !== "primary_source_pending_owner" ||
      storedReferenceFreshness(note, now) !== "within_review_window" ||
      note.bureau != null
    )
      continue;
    const floor =
      note.rule_key === "min_score" &&
      !note.score_model &&
      /^FICO score (?:of \d+ or higher \(FICO version not disclosed\)|at least \d+\.)$|^Published minimum FICO score \d+; higher thresholds may apply\.$/i.test(
        note.criterion,
      )
        ? Number(note.threshold)
        : note.seed_key === "prosper-general-score-reference-20261130" &&
            note.product_id === "8f8fa2ae-17c0-42ec-a211-ddfc00f69686" &&
            note.source_url === "https://www.prosper.com/personal-loans" &&
            note.criterion ===
              "Consumer product FAQ states credit score at least 600 for borrowers accepting a loan."
          ? 600
          : null;
    if (
      floor != null &&
      Number.isInteger(floor) &&
      floor >= 300 &&
      floor <= 850 &&
      minimum >= floor
    )
      reasons.push(
        `Numerical reference only: all displayed scores are at least ${floor}; model compatibility is unknown. Confirm with lender.`,
      );
  }
  return [...new Set(reasons)];
}

import { SCORE_MODELS } from "./labels";
import { sameScoreModel } from "./match-engine";
import type { reportCreditProfile } from "./report-credit-profile";

type Profile = ReturnType<typeof reportCreditProfile>;
type Candidate = {
  rule_key: string | null;
  threshold: unknown;
  bureau: string | null;
  score_model: string | null;
  lookback_months: number | null;
  criterion: string;
  review_status: string;
  evidence_status: string;
};

function count(value: unknown): number | null {
  const number = typeof value === "string" && /^\d+$/.test(value) ? Number(value) : value;
  return typeof number === "number" && Number.isSafeInteger(number) && number >= 0
    ? number
    : null;
}

/** Numerical references for explicitly structured, retained primary-source notes.
 * Never return a pass/fail result or substitute a different score model. The
 * lender's actual bureau, version, deduplication and other criteria stay unknown.
 */
export function storedCreditReference(candidate: Candidate, profiles: Profile | undefined) {
  const threshold = count(candidate.threshold);
  if (
    !profiles ||
    threshold == null ||
    !["pending", "kept_as_note"].includes(candidate.review_status) ||
    candidate.evidence_status !== "primary_source_pending_owner"
  )
    return null;

  const applicable = profiles.filter(
    (profile) => candidate.bureau == null || profile.bureau === candidate.bureau,
  );
  if (
    candidate.rule_key === "min_score" &&
    threshold > 0 &&
    threshold <= 1000 &&
    (candidate.score_model ||
      /^FICO score of \d+ or higher \(FICO version not disclosed\)$/i.test(candidate.criterion))
  ) {
    const readings = applicable.flatMap((profile) =>
      profile.scores
        .filter(
          (score) =>
            score.value != null &&
            Number.isSafeInteger(score.value) &&
            score.value > 0 &&
            score.value <= 1000 &&
            SCORE_MODELS.some((model) => sameScoreModel(model, score.model)) &&
            (candidate.score_model
              ? sameScoreModel(score.model, candidate.score_model)
              : /^FICO\b/i.test(score.model)),
        )
        .map((score) => ({
          bureau: profile.bureau,
          label: score.model,
          value: score.value,
        })),
    );
    return {
      label: "Stored minimum-score reference",
      threshold,
      readings,
      limitation: candidate.score_model
        ? "Stored criterion only; exact lender applicability is not established."
        : "The lender's FICO version is unspecified; these scores are not interchangeable.",
    };
  }

  if (
    candidate.rule_key === "max_inquiries" &&
    candidate.lookback_months === 6 &&
    /after duplicates are removed/i.test(candidate.criterion)
  ) {
    return {
      label: "Stored six-month deduplicated inquiry maximum",
      threshold,
      readings: applicable.map((profile) => ({
        bureau: profile.bureau,
        label: "Reported inquiry count (not deduplicated)",
        value: profile.summaries.find((field) => field.key === "inquiries_6mo")?.value ?? null,
      })),
      limitation: "Raw report counts cannot establish the lender's deduplicated count.",
    };
  }
  return null;
}

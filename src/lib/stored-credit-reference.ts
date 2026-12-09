import { SCORE_MODELS } from "./labels";
import { isStale, sameScoreModel } from "./match-engine";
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
  verified_on: string;
  effective_date: string | null;
  stale_after_days: number;
};

export function storedReferenceFreshness(
  candidate: Pick<Candidate, "verified_on" | "effective_date" | "stale_after_days">,
  now: Date,
) {
  if (isStale(candidate.verified_on, candidate.stale_after_days, now)) return "review_due";
  if (candidate.effective_date != null) {
    const effective = new Date(`${candidate.effective_date}T00:00:00Z`);
    if (
      !Number.isFinite(effective.getTime()) ||
      effective.toISOString().slice(0, 10) !== candidate.effective_date ||
      effective > now
    )
      return "review_due";
  }
  return "within_review_window";
}

/** Published FICO floors retained in primary-source records, with no model inferred. */
export function publishedFicoFloor(criterion: string): number | null {
  for (const pattern of [
    /^FICO score of (\d+) or higher \(FICO version not disclosed\)$/i,
    /^FICO score at least (\d+)\.$/i,
    /^Published minimum FICO score (\d+); higher thresholds may apply\.$/i,
  ]) {
    const matched = pattern.exec(criterion);
    if (matched) return Number(matched[1]);
  }
  return null;
}

function count(value: unknown): number | null {
  const number = typeof value === "string" && /^\d+$/.test(value) ? Number(value) : value;
  return typeof number === "number" && Number.isSafeInteger(number) && number >= 0 ? number : null;
}

/** Numerical references for explicitly structured, retained primary-source notes.
 * Never return a pass/fail result or substitute a different score model. The
 * lender's actual bureau, version, deduplication and other criteria stay unknown.
 */
export function storedCreditReference(
  candidate: Candidate,
  profiles: Profile | undefined,
  now = new Date(),
) {
  const threshold = count(candidate.threshold);
  if (
    !profiles ||
    storedReferenceFreshness(candidate, now) !== "within_review_window" ||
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
    (candidate.score_model || publishedFicoFloor(candidate.criterion) === threshold)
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
      ruleKey: "min_score" as const,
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
      ruleKey: "max_inquiries" as const,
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

/** Exact product/source-bound typical guidance, never a minimum eligibility rule.
 * Only a current retained primary note can supply the reference. No archive import.
 */
const typicalScoreNotes = [
  {
    seed: "wf-businessline-typical-fico",
    product: "759d5708-4705-4494-97cb-0b847876e520",
    source: "https://www.wellsfargo.com/biz/business-credit/lines-of-credit/",
    threshold: 680,
    comparison: "gte",
  },
  {
    seed: "bofa-unsecured-line-typical-fico",
    product: "d977add7-50f8-4e22-9fea-7f3045f3a867",
    source: "https://business.bankofamerica.com/en/business-loans/unsecured-line-of-credit",
    threshold: 700,
    comparison: "gt",
  },
  {
    seed: "bofa-term-typical-fico",
    product: "9f1a6690-4a9c-419f-8cc6-24765690f6d0",
    source: "https://business.bankofamerica.com/en/business-loans/unsecured-loan",
    threshold: 700,
    comparison: "gt",
  },
] as const;

export function storedTypicalFicoReference(
  candidate: Candidate & {
    seed_key: string | null;
    product_id: string;
    source_url: string;
  },
  profiles: Profile | undefined,
  now = new Date(),
) {
  const entry = typicalScoreNotes.find(
    (item) =>
      item.seed === candidate.seed_key &&
      item.product === candidate.product_id &&
      item.source === candidate.source_url,
  );
  if (
    !entry ||
    !profiles ||
    storedReferenceFreshness(candidate, now) !== "within_review_window" ||
    !["pending", "kept_as_note"].includes(candidate.review_status) ||
    candidate.evidence_status !== "primary_source_pending_owner" ||
    candidate.rule_key != null ||
    !/\bFICO\b/i.test(candidate.criterion) ||
    !/\btypical(?:ly)?\b/i.test(candidate.criterion) ||
    !(entry.comparison === "gt"
      ? /\b(?:above|over|greater than)\s+700\b/i.test(candidate.criterion)
      : /\b(?:at least|minimum(?: of)?)\s+680\b|\b680\s*(?:\+|or higher|or above|or more)/i.test(
          candidate.criterion,
        )) ||
    (candidate.threshold != null && count(candidate.threshold) !== entry.threshold)
  )
    return null;

  return {
    ruleKey: "min_score" as const,
    label: "Typical FICO score guidance (not a minimum rule)",
    threshold: entry.threshold,
    comparison: entry.comparison,
    sourceUrl: entry.source,
    readings: profiles
      .filter((profile) => candidate.bureau == null || profile.bureau === candidate.bureau)
      .flatMap((profile) =>
        profile.scores
          .filter(
            (score) =>
              score.value != null &&
              Number.isSafeInteger(score.value) &&
              score.value > 0 &&
              score.value <= 1000 &&
              /^FICO\b/i.test(score.model) &&
              SCORE_MODELS.some((model) => sameScoreModel(model, score.model)) &&
              (!candidate.score_model || sameScoreModel(score.model, candidate.score_model)),
          )
          .map((score) => ({ bureau: profile.bureau, label: score.model, value: score.value })),
      ),
    limitation:
      "Typical guidance only; policy date, lender score version and bureau are not established. No eligibility decision or ranking effect.",
  };
}

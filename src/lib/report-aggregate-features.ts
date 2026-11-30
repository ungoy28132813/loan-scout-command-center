import { REPORT_FIELDS, SCORE_MODELS } from "./labels";
import { sameScoreModel } from "./match-engine";
import type { reportCreditProfile } from "./report-credit-profile";
import type { attestedCreditCharacteristics } from "./attested-credit-characteristics";

type Profile = ReturnType<typeof reportCreditProfile>[number] & {
  characteristics: ReturnType<typeof attestedCreditCharacteristics>;
};

// Fixed, coarse statistical features, not lender criteria. Null is its own
// feature value. Never include raw scores, exact balances, account identifiers,
// dates, applicant identifiers or questionnaire responses in the aggregate key.
function band(value: number | null | undefined, width: number, cap: number) {
  return value != null && Number.isFinite(value) && value >= 0
    ? Math.min(cap, Math.floor(value / width))
    : null;
}

function scoreBands(row: Profile) {
  return SCORE_MODELS.flatMap((model) => {
    const scores = row.scores.filter((score) => sameScoreModel(score.model, model));
    if (!scores.length) return [];
    const value = scores[0]?.value;
    const valid =
      value != null &&
      Number.isSafeInteger(value) &&
      value > 0 &&
      value <= 1000 &&
      scores.every((score) => score.value === value);
    return [[model, valid ? band(value, 50, 20) : null]];
  });
}

export function aggregateReportFeatures(profile: readonly Profile[]) {
  return [...profile]
    .sort((a, b) => a.bureau.localeCompare(b.bureau))
    .map((row) => {
      const summary = REPORT_FIELDS.map(([key]) => {
        const readings = row.summaries.filter((field) => field.key === key);
        const value = readings[0]?.value;
        const consistent = readings.every((field) => field.value === value);
        if (!consistent) return [key, null];
        if (key === "utilization_pct") return [key, band(value, 25, 4)];
        if (key === "months_since_bankruptcy") return [key, band(value, 12, 10)];
        if (key === "bankruptcy_on_file") return [key, value === 0 || value === 1 ? value : null];
        return [key, band(value, 1, 5)];
      });
      const a = row.characteristics;
      return [
        row.bureau,
        scoreBands(row),
        summary,
        band(row.attestedOwnedUtilization, 25, 4),
        a
          ? [
              band(a.accountCount, 5, 10),
              band(a.openAccountCount, 5, 10),
              band(a.oldestMonths, 24, 10),
              band(a.averageMonths, 24, 10),
              band(a.newAccounts3mo, 1, 5),
              band(a.newAccounts6mo, 1, 5),
              band(a.newAccounts12mo, 1, 5),
              band(a.newAccounts24mo, 1, 5),
              band(a.ownedOpenRevolvingCount, 1, 10),
              band(a.ownedRevolvingTotalLimit, 5000, 20),
              band(a.ownedRevolvingHighestLimit, 5000, 20),
              band(a.ownedRevolvingAverageLimit, 5000, 20),
              band(a.ownedRevolvingBalance, 5000, 20),
            ]
          : null,
      ];
    });
}

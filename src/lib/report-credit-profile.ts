import type { Bureau, Facts } from "./match-engine";
import { REPORT_FIELDS } from "./labels";

const bureaus: Bureau[] = ["transunion", "experian", "equifax"];

/** The same verified facts used by report-only matching; no cross-bureau averaging. */
export function reportCreditProfile(facts: Facts) {
  return bureaus.map((bureau) => {
    const scores = facts.scores
      .filter((score) => score.bureau === bureau)
      .map(({ model, value }) => ({
        model,
        value:
          value != null && Number.isSafeInteger(value) && value > 0 ? value : null,
      }));
    const summaries = REPORT_FIELDS.map(([key, label]) => {
      const value = facts.bureau[bureau]?.[key];
      const valid =
        value != null &&
        Number.isFinite(value) &&
        value >= 0 &&
        (key === "utilization_pct" ||
          (Number.isSafeInteger(value) &&
            (key !== "bankruptcy_on_file" || value === 0 || value === 1)));
      return { key, label, value: valid ? value : null };
    });
    const owned = facts.attestedOwnedUtilization?.[bureau];
    const attestedOwnedUtilization =
      owned != null && Number.isFinite(owned) && owned >= 0 ? owned : null;
    return {
      bureau,
      scores,
      summaries,
      attestedOwnedUtilization,
      verifiedSummaryCount: summaries.filter((field) => field.value != null).length,
      totalSummaryCount: summaries.length,
    };
  });
}

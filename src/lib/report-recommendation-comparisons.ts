import { evaluateRule, type Bureau, type Condition, type Facts, type Rule } from "./match-engine";
import type { creditCompatibility } from "./report-only-screening";
import type { attestedCreditCharacteristics } from "./attested-credit-characteristics";

const bureaus: Bureau[] = ["transunion", "experian", "equifax"];
const supportedUnscoped = new Set([
  "min_open_tradelines",
  "min_months_since_bankruptcy",
]);

/** Sensitivity analysis, not a substitute for an exact lender bureau. Keep the
 * original rule unknown and never feed these hypothetical results into ranking.
 */
export function bureauComparisonReferences(
  rules: readonly Rule[],
  conditions: readonly Condition[],
  facts: Facts,
  now: Date,
) {
  return rules
    .filter(
      (rule) =>
        rule.bureau == null &&
        rule.source_tier === "verified_primary" &&
        supportedUnscoped.has(rule.rule_key) &&
        conditions.some(
          (condition) =>
            condition.rule_id === rule.id &&
            condition.outcome === "unknown" &&
            !condition.stale &&
            condition.explanation.startsWith("This exact bureau-specific field was not confirmed."),
        ),
    )
    .map((rule) => ({
      ruleId: rule.id,
      ruleKey: rule.rule_key,
      comparisons: bureaus.map((bureau) => {
        const condition = evaluateRule({ ...rule, bureau }, facts, now);
        return {
          bureau,
          required: condition.required,
          observed: condition.observed,
          outcome: condition.stale ? ("unknown" as const) : condition.outcome,
        };
      }),
    }));
}

export function creditEvidenceMetrics(compatibility: ReturnType<typeof creditCompatibility>) {
  const met = compatibility.met.length;
  const unmet = compatibility.unmet.length;
  const documented = met + unmet + compatibility.partial.length + compatibility.unknown.length;
  const total = documented + compatibility.notDocumented.length;
  return {
    trackedAreas: total,
    metAreas: met,
    documentedCoveragePct: total ? Math.round((100 * documented) / total) : null,
    resolvedCoveragePct: total ? Math.round((100 * (met + unmet)) / total) : null,
    metAmongResolvedPct: met + unmet ? Math.round((100 * met) / (met + unmet)) : null,
  };
}

type Characteristics = NonNullable<ReturnType<typeof attestedCreditCharacteristics>>;
type FundingProfile = { bureau: Bureau; characteristics: Characteristics | null };
type CatalogRange = { min: number | null; max: number | null } | null | undefined;

function recordedAmount(value: number | null | undefined): number | null {
  return value != null && Number.isFinite(value) && value >= 0 ? value : null;
}

/** A report-based amount comparison, not an estimate of new credit or affordability.
 * Compare each bureau separately. An existing balance or limit is never a lender offer.
 */
export function reportFundingContext(
  productType: string,
  profiles: readonly FundingProfile[],
  range: CatalogRange,
) {
  const personalLoan = productType === "personal_loan";
  const personalCard = productType === "credit_card";
  if (!personalLoan && !personalCard) return [];
  return profiles.map(({ bureau, characteristics }) => {
    const amount = recordedAmount(
      personalLoan
        ? characteristics?.ownedRevolvingBalance
        : characteristics?.ownedRevolvingHighestLimit,
    );
    const min = recordedAmount(range?.min);
    const max = recordedAmount(range?.max);
    const comparison =
      amount == null || amount === 0 || min == null || max == null || min <= 0 || max < min
        ? ("unknown" as const)
        : amount < min
          ? ("below_range" as const)
          : amount > max
            ? ("above_range" as const)
            : ("within_range" as const);
    return {
      bureau,
      reference: personalLoan ? ("reported_balance" as const) : ("existing_limit" as const),
      amount,
      comparison,
    };
  });
}

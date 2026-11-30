import type { Bureau, Facts } from "./match-engine";
import type { attestedCreditCharacteristics } from "./attested-credit-characteristics";

type Characteristics = ReturnType<typeof attestedCreditCharacteristics>;
type Population = Partial<Record<Bureau, Characteristics>>;

/** Both sources describe the same dated bureau population. Do not choose the
 * more favorable count, substitute missing summaries, or compare unlike
 * utilization measures. Quarantine conflicting population-derived metrics.
 */
export function reconcileAttestedPopulation(facts: Facts, population: Population) {
  const bureau = { ...facts.bureau };
  const attested = { ...facts.attestedOwnedUtilization };
  const characteristics = { ...population };
  const warnings = new Set(facts.criticalWarnings);
  for (const name of ["transunion", "experian", "equifax"] as const) {
    const summary = bureau[name];
    const accounts = population[name];
    if (!summary || !accounts) continue;
    const conflicting = (
      [
        ["total_tradelines", accounts.accountCount],
        ["open_tradelines", accounts.openAccountCount],
      ] as const
    ).filter(([key, count]) => summary[key] != null && summary[key] !== count);
    if (!conflicting.length) continue;
    const sanitized = { ...summary };
    for (const [key] of conflicting) sanitized[key] = null;
    bureau[name] = sanitized;
    delete attested[name];
    characteristics[name] = null;
    warnings.add(
      `${name}: verified account summaries disagree with the attested population. Conflicting counts and population-derived characteristics remain Unknown.`,
    );
  }
  return {
    facts: {
      ...facts,
      bureau,
      attestedOwnedUtilization: attested,
      criticalWarnings: [...warnings],
    },
    characteristics,
  };
}

import type { Facts } from "./match-engine";
import { REPORT_FIELDS } from "./labels";

/** Cross-check the selected report, not prior reports or assumed lender criteria.
 * Contradictions withhold only the affected fields. Preserve unrelated readings.
 */
export function reconcileReportFacts(facts: Facts): Facts {
  const bureau: Facts["bureau"] = {};
  const warnings = new Set(facts.criticalWarnings);
  for (const name of ["transunion", "experian", "equifax"] as const) {
    const existing = facts.bureau[name];
    if (!existing) continue;
    const values = { ...existing };
    const invalidate = (keys: string[], reason: string) => {
      for (const key of keys) if (values[key] != null) values[key] = null;
      warnings.add(`${name}: ${reason}; affected fields remain Unknown.`);
    };
    for (const [key] of REPORT_FIELDS) {
      const value = values[key];
      if (
        value != null &&
        (!Number.isFinite(value) ||
          value < 0 ||
          (key !== "utilization_pct" && !Number.isSafeInteger(value)) ||
          (key === "bankruptcy_on_file" && value !== 0 && value !== 1))
      )
        invalidate([key], `Invalid ${key} reading`);
    }
    const windows = [
      "inquiries_30d",
      "inquiries_3mo",
      "inquiries_6mo",
      "inquiries_12mo",
      "inquiries_24mo",
    ];
    const inconsistent = new Set<string>();
    for (const [index, short] of windows.entries()) {
      for (const long of windows.slice(index + 1)) {
        if (values[short] != null && values[long] != null && values[short]! > values[long]!) {
          inconsistent.add(short);
          inconsistent.add(long);
        }
      }
    }
    if (inconsistent.size)
      invalidate([...inconsistent], "Inquiry counts disagree across nested lookback windows");

    const total = values.total_tradelines;
    const accountKeys = ["open_tradelines", "delinquent_accounts_count"];
    const contradictory = accountKeys.filter(
      (key) => total != null && values[key] != null && values[key]! > total,
    );
    if (contradictory.length)
      invalidate(["total_tradelines", ...contradictory], "Account counts exceed the reported total");
    if (values.bankruptcy_on_file === 0 && values.months_since_bankruptcy != null)
      invalidate(
        ["bankruptcy_on_file", "months_since_bankruptcy"],
        "Bankruptcy status and reported filing age disagree",
      );
    bureau[name] = values;
  }
  return { ...facts, bureau, criticalWarnings: [...warnings] };
}

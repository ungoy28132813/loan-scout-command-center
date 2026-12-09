import {
  outcomeLabelReadiness,
  type OutcomeApplication,
  type OutcomeEvidence,
} from "./prediction-outcome-evidence";

type Counts = {
  enrolled: number;
  preliminaryDecisions: number;
  preliminaryAmounts: number;
  awaitingEvidence: number;
  trainingReady: number;
};

const empty = (): Counts => ({
  enrolled: 0,
  preliminaryDecisions: 0,
  preliminaryAmounts: 0,
  awaitingEvidence: 0,
  trainingReady: 0,
});

/** Derived intake, not a model dataset. No enrollment writes or date exclusions.
 * No individual row, identifier or amount leaves the result except public product IDs.
 * Mutable application rows cannot establish immutable pre-application provenance.
 */
export function calibrationIntake(
  products: readonly { id: string }[],
  applications: readonly OutcomeApplication[],
  outcomes: readonly OutcomeEvidence[],
  now: Date,
) {
  const rows = new Map(products.map((product) => [product.id, empty()]));
  const unmapped = empty();
  const totals = empty();
  const byApplication = new Map<string, OutcomeEvidence[]>();
  for (const outcome of outcomes) {
    const group = byApplication.get(outcome.application_id) ?? [];
    group.push(outcome);
    byApplication.set(outcome.application_id, group);
  }
  const seen = new Set<string>();
  for (const app of applications) {
    if (seen.has(app.id)) throw new Error("Repeated application in intake");
    seen.add(app.id);
    const product = rows.get(app.product_id ?? "");
    const group = byApplication.get(app.id) ?? [];
    const readiness = outcomeLabelReadiness(app, group.length === 1 ? group[0] : null, now);
    const ready = Boolean(product) && readiness.labelReady;
    for (const count of [totals, product ?? unmapped]) {
      count.enrolled++;
      if (ready) count.preliminaryDecisions++;
      if (ready && readiness.amountReady) count.preliminaryAmounts++;
      if (!ready) count.awaitingEvidence++;
    }
  }
  return {
    totals,
    unmapped,
    orphanOutcomes: outcomes.filter((outcome) => !seen.has(outcome.application_id)).length,
    products: [...rows].map(([productId, counts]) => ({ productId, ...counts })),
  };
}

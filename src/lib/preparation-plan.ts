import {
  preparationNote,
  preparationRegistration,
  type PreparationCandidate,
  type PreparationNote,
} from "./priority-preparation";
import { storedReferenceFreshness } from "./stored-credit-reference";
import { classifyPreparation, type ResearchRuleClass } from "./lender-rule-workflow";

export const PREPARATION_PHASES: readonly PreparationNote["phase"][] = [
  "Program review",
  "Request planning",
  "Application",
  "Funding",
  "Account servicing",
];

type Candidate = PreparationCandidate & {
  verified_on: string;
  stale_after_days: number;
  effective_date: string | null;
};

export type PreparationPlanEntry = {
  seed: string;
  phase: PreparationNote["phase"];
  source: string;
  version: string | null;
} & (
  | ({ status: "available"; action: string; limitation: string } & ResearchRuleClass)
  | {
      status: "review_due";
      ruleType: ResearchRuleClass["ruleType"];
      reason: "duplicate" | "version_changed" | "outside_review_window";
    }
);

/** Non-enforced workflow checks for one evidence snapshot; never a ranking or eligibility test. */
export function productPreparationPlan(
  productId: string,
  candidates: readonly Candidate[],
  now: Date,
): PreparationPlanEntry[] {
  const groups = new Map<string, { note: PreparationNote; candidates: Candidate[] }>();
  for (const candidate of candidates) {
    if (candidate.product_id !== productId) continue;
    const note = preparationRegistration(candidate);
    if (!note) continue;
    const group = groups.get(note.seed);
    if (group) group.candidates.push(candidate);
    else groups.set(note.seed, { note, candidates: [candidate] });
  }
  const plan: PreparationPlanEntry[] = [];
  for (const { note, candidates: records } of groups.values()) {
    const candidate = records[0]!;
    const base = {
      seed: note.seed,
      phase: note.phase,
      source: note.source,
      version: records.length === 1 ? candidate.version_label : null,
    };
    const ruleClass = classifyPreparation(note);
    const ruleType = ruleClass.ruleType;
    if (records.length !== 1) {
      plan.push({ ...base, ruleType, status: "review_due", reason: "duplicate" });
      continue;
    }
    const current = preparationNote(candidate);
    if (!current) {
      plan.push({ ...base, ruleType, status: "review_due", reason: "version_changed" });
      continue;
    }
    if (storedReferenceFreshness(candidate, now) === "review_due") {
      plan.push({ ...base, ruleType, status: "review_due", reason: "outside_review_window" });
      continue;
    }
    plan.push({
      ...base,
      ...ruleClass,
      status: "available",
      action: current.action,
      limitation: current.limitation,
    });
  }
  return plan.sort(
    (a, b) =>
      PREPARATION_PHASES.indexOf(a.phase) - PREPARATION_PHASES.indexOf(b.phase) ||
      a.seed.localeCompare(b.seed),
  );
}

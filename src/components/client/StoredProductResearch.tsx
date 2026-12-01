import type { StoredResearchCandidate } from "@/lib/pending-research";
import { validHttpsUrl } from "@/lib/lender-research";
import {
  PREPARATION_PHASES,
  productPreparationPlan,
  type PreparationPlanEntry,
} from "@/lib/preparation-plan";
import { storedReferenceFreshness } from "@/lib/stored-credit-reference";
import { LENDER_RULE_LABEL } from "@/lib/lender-rule-workflow";

/** Display saved research from the same screened snapshot; no independent database read. */
export function StoredProductResearch({
  items,
  snapshotDate,
  productId,
}: {
  items: readonly StoredResearchCandidate[];
  productId: string;
  snapshotDate: string;
}) {
  const now = new Date(snapshotDate);
  const productItems = items.filter((item) => item.product_id === productId);
  const plan = productPreparationPlan(productId, productItems, now);
  return (
    <section className="space-y-2 rounded border p-2 text-xs">
      <p className="font-medium">Stored research only, not an underwriting decision</p>
      <p>
        These existing findings are not active matching rules. They do not generate approval odds,
        approval amounts or eligibility conclusions.
      </p>
      <ProductPreparationPlan entries={plan} />
      {productItems.length === 0 && <p>No pending or retained research notes for this product.</p>}
      {productItems.map((item) => (
        <div key={item.id} className="space-y-1 border-t pt-2">
          <p className="font-medium">{item.criterion}</p>
          <p>Scope: {item.scope}</p>
          <p>
            {item.review_status === "pending" ? "Pending review" : "Retained as note"} ·{" "}
            {item.evidence_status.replaceAll("_", " ")}
          </p>
          {item.not_enforced_reason && <p>Not enforced: {item.not_enforced_reason}</p>}
          <p>
            {storedReferenceFreshness(item, now) === "review_due"
              ? "Source review due; numerical reference withheld."
              : "Within recorded review window; not an approved rule."}
          </p>
          <p>
            {item.source_title} · recorded check {item.verified_on}
            {item.version_label ? ` · version ${item.version_label}` : ""}
            {item.effective_date ? ` · effective ${item.effective_date}` : ""}
            {item.source_locator ? ` · ${item.source_locator}` : ""}
            {validHttpsUrl(item.source_url) && (
              <>
                {" · "}
                <a
                  className="underline"
                  href={item.source_url}
                  target="_blank"
                  rel="noopener noreferrer"
                >
                  Source
                </a>
              </>
            )}
          </p>
        </div>
      ))}
    </section>
  );
}

const reviewMessages: Record<
  Extract<PreparationPlanEntry, { status: "review_due" }>["reason"],
  string
> = {
  duplicate: "Multiple source records match this step. Reconcile the evidence before using it.",
  version_changed:
    "Source version changed or is missing. Review the new source before using this step.",
  outside_review_window: "Source review is due. Recheck current terms before using this step.",
};

export function ProductPreparationPlan({ entries }: { entries: readonly PreparationPlanEntry[] }) {
  if (!entries.length) return null;
  const due = entries.filter((entry) => entry.status === "review_due").length;
  const conditional = entries.filter((entry) => entry.ruleType === "conditional").length;
  return (
    <section className="space-y-2 rounded border p-2">
      <p className="font-medium">Conditional and advisory workflow</p>
      <p>
        {conditional} conditional check(s) · {entries.length - conditional} advisory step(s).
        Conditional applicability must be confirmed; neither class changes eligibility or scoring.
      </p>
      <p>
        {entries.length - due} reference step(s) within the recorded review window; {due} require
        source review. Use these to prepare accurate information, not to infer approval or a
        recommended application order across lenders.
      </p>
      {PREPARATION_PHASES.map((phase) => {
        const steps = entries.filter((entry) => entry.phase === phase);
        if (!steps.length) return null;
        return (
          <div key={phase} className="space-y-1">
            <p className="font-medium">{phase}</p>
            <ul className="space-y-2">
              {steps.map((step) => (
                <li key={step.seed} className="space-y-1 rounded border p-2">
                  <p className="font-medium">{LENDER_RULE_LABEL[step.ruleType]}</p>
                  {step.status === "available" ? (
                    <>
                      {step.ruleType === "conditional" && (
                        <>
                          <p>Check applicability: {step.applicability}</p>
                          <p>Confirmation required; no pass or fail inferred.</p>
                        </>
                      )}
                      <p>{step.action}</p>
                      <p>{step.limitation}</p>
                    </>
                  ) : (
                    <p>{reviewMessages[step.reason]}</p>
                  )}
                  {step.version && <p>Recorded source version: {step.version}</p>}
                  {validHttpsUrl(step.source) && (
                    <a
                      className="underline"
                      href={step.source}
                      target="_blank"
                      rel="noopener noreferrer"
                    >
                      Preparation source
                    </a>
                  )}
                </li>
              ))}
            </ul>
          </div>
        );
      })}
    </section>
  );
}

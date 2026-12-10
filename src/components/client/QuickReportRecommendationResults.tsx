import { useState } from "react";
import { quickReportRecommendations, type QuickProduct } from "@/lib/quick-report-recommendations";
import type { ParseResult } from "@/lib/credit-report-parser/types";
import type { Rule } from "@/lib/match-engine";
import { evidencePriority } from "@/lib/evidence-priority";
import { offerOnlyFundingContext } from "@/lib/report-funding-evidence";
import { ProductResearchContext, GeneralResearchContext } from "./ProductResearchContext";
import { LoanPaymentScenario } from "./LoanPaymentScenario";
import { ResearchPlanningReference } from "./ResearchPlanningReference";
import { CardPlanningReference } from "./CardPlanningReference";
import { NoncardPlanningReference } from "./NoncardPlanningReference";
import type { StoredResearchCandidate } from "@/lib/pending-research";
import { ProductPreparationPlan } from "./StoredProductResearch";
import {
  currentCardOriginationReference,
  personalLoanTypicalComparison,
  prosperAmountScenarios,
} from "@/lib/funding-amount-references";

const families: [string, string[]][] = [
  ["Personal credit cards", ["credit_card"]],
  ["Personal loans", ["personal_loan"]],
  ["Personal lines of credit", ["personal_line_of_credit"]],
  ["Business credit cards", ["business_credit_card"]],
  ["Business loans and lines of credit", ["business_loan", "business_line_of_credit"]],
  ["Other products and card features", ["credit_card_feature"]],
];
const money = (value: number | null) =>
  value == null
    ? "Not disclosed"
    : value.toLocaleString("en-US", {
        style: "currency",
        currency: "USD",
        maximumFractionDigits: 0,
      });

const tiers = [
  "Reported credit comparison aligns",
  "Score guidance aligns",
  "Conditional / insufficient evidence",
  "Reported condition conflict",
];

export function QuickReportRecommendationResults({
  report,
  products,
  rules,
  research,
  now = new Date(),
}: {
  report: ParseResult;
  products: QuickProduct[];
  rules: Rule[];
  research: StoredResearchCandidate[];
  now?: Date;
}) {
  const [scenario, setScenario] = useState<"unknown" | "individual">("unknown");
  const { rows, facts } = quickReportRecommendations(
    report,
    products,
    rules,
    research,
    now,
    scenario,
  );
  const positive = rows.filter((row) => row.tier < 2);
  const knownTypes = new Set(families.flatMap(([, types]) => types));
  const groups = [
    ...families,
    [
      "Additional catalog products",
      rows
        .filter((row) => !knownTypes.has(row.product.product_type))
        .map((row) => row.product.product_type),
    ] as [string, string[]],
  ];
  return (
    <section
      className="space-y-3 rounded border bg-background p-4"
      aria-label="Automatic funding recommendations"
    >
      <h2 className="font-display text-2xl">Automatic funding recommendations</h2>
      <label className="flex items-center gap-2 text-sm">
        <input
          type="checkbox"
          checked={scenario === "individual"}
          onChange={(event) => setScenario(event.target.checked ? "individual" : "unknown")}
        />
        Explore individual-application scenario (hypothetical)
      </label>
      {scenario === "individual" && (
        <p className="rounded border p-2 text-xs">
          Individual application assumed for comparison only. Actual application mode remains
          unknown. No application or eligibility decision is made.
        </p>
      )}
      <p className="text-sm">
        {rows.length} products screened · {positive.length} positive report comparisons ·{" "}
        {rows.filter((row) => row.tier === 2).length} conditional ·{" "}
        {rows.filter((row) => row.tier === 3).length} reported conflicts
      </p>
      <p className="text-xs text-muted-foreground">
        Internal, provisional report-only results. No extra questions are required. Income, business
        details, lender membership and missing score models remain unknown. No application is
        submitted or strategy published. A positive comparison is not approval.
      </p>
      <p className="text-xs text-muted-foreground">
        Within otherwise equal credit-comparison groups, stronger amount-planning evidence appears
        first. This is research usability, not approval likelihood. Original applications are not
        required for this planning view.
      </p>
      <p className="text-sm">
        {rows.filter((row) => row.researchPlanning.individualized).length} applicant-history
        scenarios · {rows.filter((row) => row.researchPlanning.basis === "reported_typical").length}{" "}
        typical ranges without individual history ·{" "}
        {rows.filter((row) => row.researchPlanning.referenceCount > 0).length} products with
        archived context
      </p>
      <GeneralResearchContext />
      <LoanPaymentScenario
        products={rows
          .filter((row) => row.failures === 0 && !row.referenceConflict)
          .map((row) => row.product)}
        now={now}
      />
      {report.warnings
        .filter((warning) =>
          /detail block\(s\)|account status or summary counts conflict|family disclosed/i.test(
            warning,
          ),
        )
        .map((warning) => (
          <p key={warning} className="text-xs text-muted-foreground">
            {warning}
          </p>
        ))}
      <div className="grid gap-2 sm:grid-cols-3">
        {(["transunion", "experian", "equifax"] as const).map((bureau) => (
          <div key={bureau} className="rounded border p-2 text-sm">
            <strong className="capitalize">{bureau}</strong>
            {report.scores
              .filter((score) => score.bureau === bureau)
              .map((score, index) => (
                <div key={index}>
                  {score.value} · {score.model ?? "Model not stated"}
                  {score.needsReview ? " (review needed)" : " (extracted)"}
                </div>
              ))}
            {!report.scores.some((score) => score.bureau === bureau) && <div>Score unknown</div>}
            <div>Collections: {facts.bureau[bureau]?.["collections_count"] ?? "Unknown"}</div>
            <div>Charge-offs: {facts.bureau[bureau]?.["chargeoffs_count"] ?? "Unknown"}</div>
          </div>
        ))}
      </div>
      {Object.values(facts.bureau).some((fields) => (fields["collections_count"] ?? 0) > 0) && (
        <p className="text-xs text-muted-foreground">
          Collection counts describe the report, not a lender's automatic denial rule. Paid
          collections may still affect FICO 8 even when newer scoring models disregard them. Confirm
          the lender's scoring model and collection policy.{" "}
          <a
            href="https://www.experian.com/blogs/ask-experian/can-paying-off-collections-raise-your-credit-score/"
            className="underline"
            target="_blank"
            rel="noreferrer noopener"
          >
            Experian scoring guidance
          </a>
        </p>
      )}
      {report.diagnostics?.accountPopulation?.some((row) => row.mismatch) && (
        <div className="rounded border p-3 text-sm">
          <strong>Incomplete account population</strong>
          {report.diagnostics.accountPopulation.map((row) => (
            <div key={row.bureau} className="capitalize">
              {row.bureau}: {row.observedTotal} detailed accounts found /{" "}
              {row.printedTotal ?? "Unknown"} printed total
            </div>
          ))}
          <p className="mt-1 text-xs text-muted-foreground">
            Missing account details may be absent from the PDF itself. Re-export after the full
            report loads. Partial planning estimates use only individually documented limits and
            never verify the missing accounts.
          </p>
        </div>
      )}
      {facts.criticalWarnings.map((warning) => (
        <p key={warning} className="text-xs text-muted-foreground">
          {warning}
        </p>
      ))}
      {!positive.length && (
        <p className="rounded border p-2 text-sm">
          No model-compatible positive credit comparison was established. Conditional product leads
          are shown below, not ranked approval predictions.
        </p>
      )}
      <p className="text-xs text-muted-foreground">
        Planning estimates use the middle half of distinct historical accounts when four or more are
        available, or the observed range for smaller samples. They use individual credit limits or
        explicitly reported unsecured loan high balances. Business scenarios require documented
        personal-credit context; they do not estimate business repayment capacity. Published product
        ranges remain separate.
      </p>
      <CardMarketReference now={now} />
      {groups.map(([label, types]) => {
        const items = rows.filter((row) => types.includes(row.product.product_type));
        if (!items.length) return null;
        return (
          <details key={label} open className="rounded border">
            <summary className="cursor-pointer p-3 font-medium">
              {label} ({items.length})
            </summary>
            <div className="overflow-x-auto">
              <table className="w-full min-w-[680px] text-left text-sm">
                <thead className="bg-muted/40">
                  <tr>
                    <th className="p-2">Lender / product</th>
                    <th className="p-2">Credit comparison</th>
                    <th className="p-2">Planning estimate</th>
                    <th className="p-2">Published amount</th>
                  </tr>
                </thead>
                <tbody className="divide-y">
                  {items.map((row) => (
                    <tr key={row.product.id} className="align-top">
                      <td className="p-2">
                        <div className="font-medium">{row.product.lenders?.name ?? "Lender"}</div>
                        <div>{row.product.name}</div>
                        {row.product.official_url?.startsWith("https://") && (
                          <a
                            className="text-xs text-primary underline"
                            href={row.product.official_url}
                            target="_blank"
                            rel="noreferrer noopener"
                          >
                            Official product page
                          </a>
                        )}
                      </td>
                      <td className="p-2">
                        <div className="font-medium">
                          {row.tier === 2 && row.modelUnknownReasons.length > 0
                            ? "Conditional numerical reference"
                            : tiers[row.tier]}
                        </div>
                        {row.core.met.length > 0 && <div>Aligned: {row.core.met.join(", ")}</div>}
                        {row.core.unmet.length > 0 && (
                          <div>Conflict: {row.core.unmet.join(", ")}</div>
                        )}
                        {row.conditions.some((condition) => condition.outcome !== "pass") && (
                          <details className="mt-1 text-xs">
                            <summary className="cursor-pointer">
                              Unresolved rule comparisons
                            </summary>
                            {row.conditions
                              .filter((condition) => condition.outcome !== "pass")
                              .map((condition) => (
                                <div key={condition.rule_id} className="mt-2">
                                  <b>{condition.label}</b>:{" "}
                                  {condition.outcome === "fail" ? "Conflict" : "Unknown"}
                                  <div>Required: {condition.required}</div>
                                  <div>Observed: {condition.observed}</div>
                                  <div>{condition.explanation}</div>
                                  {condition.source_url.startsWith("https://") && (
                                    <a
                                      className="underline"
                                      href={condition.source_url}
                                      target="_blank"
                                      rel="noreferrer noopener"
                                    >
                                      {condition.source_title}
                                    </a>
                                  )}
                                </div>
                              ))}
                          </details>
                        )}
                        {row.reasons.map((reason) => (
                          <div key={reason} className="text-xs">
                            {reason}
                          </div>
                        ))}
                        {row.referenceConflict && (
                          <div className="text-xs">
                            Some comparable score guidance does not align; confirm with lender.
                          </div>
                        )}
                        {row.modelUnknownReasons.map((reason) => (
                          <div key={reason} className="text-xs">
                            {reason}
                          </div>
                        ))}
                        {row.relevantNotes.length > 0 && (
                          <details className="mt-1 text-xs">
                            <summary className="cursor-pointer">
                              {row.relevantNotes.length} reviewed credit references
                            </summary>
                            {row.relevantNotes.map((note) => (
                              <div key={note.id} className="mt-1">
                                {note.criterion}
                                {" · "}
                                {note.evidence_status === "primary_source_pending_owner"
                                  ? "Lender source"
                                  : "Secondary source"}
                                {note.source_url.startsWith("https://") && (
                                  <>
                                    {" "}
                                    <a
                                      className="underline"
                                      href={note.source_url}
                                      target="_blank"
                                      rel="noreferrer noopener"
                                    >
                                      Source
                                    </a>
                                  </>
                                )}
                              </div>
                            ))}
                          </details>
                        )}
                        {row.communityObservations.length > 0 && (
                          <details className="mt-1 text-xs">
                            <summary className="cursor-pointer">
                              {row.communityObservations.length} community observations (research
                              only)
                            </summary>
                            {row.communityObservations.map((note) => (
                              <div key={note.id} className="mt-2">
                                {note.criterion}
                                <div className="text-muted-foreground">
                                  {note.effective_date} · priority {evidencePriority(note).priority}
                                  /100 ·{" "}
                                  {note.review_status === "pending"
                                    ? "Pending review"
                                    : "Reviewed note"}
                                </div>
                                {note.source_url.startsWith("https://") && (
                                  <a
                                    className="underline"
                                    href={note.source_url}
                                    target="_blank"
                                    rel="noreferrer noopener"
                                  >
                                    Source
                                  </a>
                                )}
                              </div>
                            ))}
                            <p className="text-muted-foreground">
                              Self-reported outcomes; not eligibility, approval odds or estimated
                              limits.
                            </p>
                          </details>
                        )}
                        {row.preparationPlan.length > 0 && (
                          <details className="mt-1 text-xs">
                            <summary className="cursor-pointer">
                              {row.preparationPlan.length} lender-specific preparation steps
                            </summary>
                            <ProductPreparationPlan entries={row.preparationPlan} />
                          </details>
                        )}
                        <div className="text-xs text-muted-foreground">
                          {row.researchCount} reviewed source notes
                        </div>
                      </td>
                      <td className="p-2">
                        {row.planningRange ? (
                          <>
                            {money(row.planningRange.min)} – {money(row.planningRange.max)}
                            <div className="text-xs text-muted-foreground">
                              {row.planningRange.basis}
                            </div>
                            <div className="text-xs text-muted-foreground">
                              Full historical range: {money(row.planningRange.historicalMin)} –{" "}
                              {money(row.planningRange.historicalMax)}
                            </div>
                            <div className="font-medium">
                              Historical planning target: {money(row.planningRange.planningTarget)}
                            </div>
                            <div className="text-xs text-muted-foreground">
                              Median-based reference, not a predicted approval or request to submit.
                            </div>
                          </>
                        ) : (
                          "Not estimable from report alone"
                        )}
                        <ResearchPlanningReference planning={row.researchPlanning} />
                        <CardPlanningReference context={row.cardPlanning} />
                        <NoncardPlanningReference context={row.noncardPlanning} />
                        <ProductResearchContext product={row.product} />
                        <ProductAmountReferences
                          product={row.product}
                          planning={row.planningRange}
                          now={now}
                        />
                      </td>
                      <td className="p-2">
                        {row.funding.catalogBounds ? (
                          <>
                            {money(row.funding.catalogBounds.min)} –{" "}
                            {money(row.funding.catalogBounds.max)}
                          </>
                        ) : row.storedFunding ? (
                          <>
                            {money(row.storedFunding.min)} – {money(row.storedFunding.max)}
                            <div className="text-xs text-muted-foreground">
                              Stored reference; incomplete or review due
                            </div>
                          </>
                        ) : (
                          "Not disclosed"
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </details>
        );
      })}
    </section>
  );
}

function CardMarketReference({ now }: { now: Date }) {
  const reference = currentCardOriginationReference(now);
  if (!reference) return null;
  return (
    <details className="rounded border p-3 text-sm">
      <summary className="cursor-pointer font-medium">New personal card market benchmarks</summary>
      <div className="mt-2 space-y-1">
        {reference.medians.map((row) => (
          <div key={row.scoreGroup}>
            Reported score group {row.scoreGroup}: {money(row.amount)} median original credit line
          </div>
        ))}
        <p className="text-xs text-muted-foreground">
          Large-bank aggregates, Q2 2026, published October 7, 2026. Not lender-specific, and no
          score model equivalence or applicant approval is assumed.
        </p>
        <a className="underline" href={reference.source} target="_blank" rel="noreferrer">
          Federal Reserve source
        </a>
      </div>
    </details>
  );
}

function ProductAmountReferences({
  product,
  planning,
  now,
}: {
  product: QuickProduct;
  planning: Parameters<typeof prosperAmountScenarios>[1];
  now: Date;
}) {
  const prosper = prosperAmountScenarios(product, planning, now);
  const typicalLoan = personalLoanTypicalComparison(product, planning, now);
  const offerOnly = offerOnlyFundingContext(product.id);
  return (
    <>
      {offerOnly && (
        <p className="mt-2 text-xs text-muted-foreground">
          {offerOnly.explanation}{" "}
          <a className="underline" href={offerOnly.source} target="_blank" rel="noreferrer">
            Lender terms (confirm current offer)
          </a>
        </p>
      )}
      {prosper && (
        <details className="mt-2 text-xs">
          <summary className="cursor-pointer font-medium">Conditional Prosper rating caps</summary>
          <p className="my-1 text-muted-foreground">
            September 2, 2026 prospectus. Actual proprietary rating is unknown. No grade is assigned
            from the report.
          </p>
          {prosper.grades.map((row) => (
            <div key={row.grade} className="my-1">
              {row.grade}: cap {money(row.cap)}
              {planning &&
                (row.overlap
                  ? ` · historical overlap ${money(row.overlap.min)} – ${money(row.overlap.max)}`
                  : " · no historical overlap")}
            </div>
          ))}
          <a className="underline" href={prosper.source} target="_blank" rel="noreferrer">
            SEC prospectus
          </a>
        </details>
      )}
      {typicalLoan && (
        <div className="mt-2 text-xs">
          Reported typical loan: {money(typicalLoan.min)} to {money(typicalLoan.max)}. Not a ceiling
          or applicant prediction.{" "}
          <a className="underline" href={typicalLoan.source} target="_blank" rel="noreferrer">
            Secondary source ({typicalLoan.publishedOn})
          </a>
          {planning && (
            <p className="text-muted-foreground">
              Historical amount overlap:{" "}
              {typicalLoan.overlap
                ? `${money(typicalLoan.overlap.min)} to ${money(typicalLoan.overlap.max)}`
                : "None. The two references differ."}{" "}
              This is a comparison only, not a funding estimate.
            </p>
          )}
        </div>
      )}
    </>
  );
}

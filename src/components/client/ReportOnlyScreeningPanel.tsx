import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { loadReportOnlyScreening } from "@/lib/load-report-only-screening";
import { coreCreditCompatibility, isCoreCreditRule } from "@/lib/report-only-screening";
import { creditEvidenceMetrics } from "@/lib/report-recommendation-comparisons";
import { hasVerifiedApplicationUrl } from "@/lib/application-pipeline";
import { StoredProductResearch } from "./StoredProductResearch";
import { ProductResearchContext, GeneralResearchContext } from "./ProductResearchContext";
import { ReportEstimationSummary } from "./ReportEstimationSummary";
import { recommendationOrdering, type RecommendationOrder } from "@/lib/recommendation-ordering";
import {
  recommendationFamilies,
  recommendationShortlist,
  type RecommendationFamily,
} from "@/lib/recommendation-shortlist";

function httpsSource(value: string | null | undefined) {
  try {
    const url = new URL(value ?? "");
    return url.protocol === "https:" && !url.username && !url.password ? url.href : null;
  } catch {
    return null;
  }
}

export function ReportOnlyScreeningPanel({ clientId }: { clientId: string }) {
  const [individual, setIndividual] = useState(true);
  const [coreOnly, setCoreOnly] = useState(true);
  const [family, setFamily] = useState<RecommendationFamily>("all");
  const [order, setOrder] = useState<RecommendationOrder>("evidence");
  const [discovery, setDiscovery] = useState<"auto" | "hidden" | "all" | "research">("all");
  const [researchProduct, setResearchProduct] = useState<string | null>(null);
  const screening = useQuery({
    queryKey: ["report-only-screening", clientId],
    queryFn: () => loadReportOnlyScreening(clientId),
    retry: false,
    gcTime: 0,
    refetchOnMount: "always",
    refetchOnWindowFocus: "always",
  });
  const result = screening.data;
  const allRows = individual ? result?.individualScenario : result?.rows;
  const rows = coreOnly
    ? allRows?.map((row) => {
        const compatibility = coreCreditCompatibility(row.compatibility);
        const conditions = row.conditions.filter((condition) =>
          isCoreCreditRule(condition.rule_key),
        );
        return {
          ...row,
          compatibility,
          conditions,
          passes: conditions.filter((condition) => condition.outcome === "pass").length,
          failures: conditions.filter((condition) => condition.outcome === "fail").length,
          unknowns: conditions.filter((condition) => condition.outcome === "unknown").length,
          activeRuleCount: row.activeCoreRuleCount ?? 0,
          creditEvidence: creditEvidenceMetrics(compatibility),
          bureauReferences: row.bureauReferences?.filter((reference) =>
            isCoreCreditRule(reference.ruleKey),
          ),
          storedReferences: row.storedReferences?.filter((reference) =>
            isCoreCreditRule(reference.ruleKey),
          ),
        };
      })
    : allRows;
  const shortlist = rows ? recommendationShortlist(rows, family) : null;
  const ordering = recommendationOrdering(shortlist?.shortlist ?? [], order);
  const unranked = shortlist
    ? [...shortlist.review, ...shortlist.insufficient, ...shortlist.unmet]
    : [];
  const familyRows = [...(shortlist?.shortlist.map(({ row }) => row) ?? []), ...unranked];
  const activeRuleProducts = familyRows.filter((row) => row.activeRuleCount > 0).length;
  const researchedProducts = familyRows.filter((row) => row.storedResearchCount > 0).length;
  const researchLeads = unranked.filter((row) => row.storedResearchCount > 0);
  const discoveryMode =
    discovery === "auto"
      ? shortlist?.shortlist.length === 0 && researchLeads.length > 0
        ? "research"
        : "hidden"
      : discovery;
  const showCatalog = discoveryMode !== "hidden";
  const researchOnly = discoveryMode === "research";
  const money = (value: number) =>
    value.toLocaleString("en-US", {
      style: "currency",
      currency: "USD",
      maximumFractionDigits: 0,
    });
  return (
    <Card>
      <CardHeader>
        <CardTitle className="label-caps">Credit report only</CardTitle>
      </CardHeader>
      <CardContent className="space-y-3 text-sm">
        <GeneralResearchContext />
        <p>
          Screen the latest staff-verified tri-merge against documented lender conditions without a
          funding goal, questionnaire or business profile. Business eligibility and all facts not
          established by the report remain unverified.
        </p>
        <label className="flex items-start gap-2">
          <input
            type="checkbox"
            checked={coreOnly}
            onChange={(event) => setCoreOnly(event.target.checked)}
          />
          Focus ranking on credit scores, collections and charge-offs only.
        </label>
        {coreOnly && (
          <p className="text-xs text-muted-foreground">
            Other underwriting factors are excluded from this view, not waived by the lender.
            Undisclosed limits stay unknown. Published score references are not active rules.
          </p>
        )}
        <Button onClick={() => void screening.refetch()} disabled={screening.isFetching}>
          {screening.isFetching ? "Screening…" : "Refresh screening"}
        </Button>
        {!screening.isFetching && screening.isError && (
          <p role="alert">
            {screening.error instanceof Error ? screening.error.message : "Screening failed."}
          </p>
        )}
        {!screening.isFetching && !screening.isError && result && rows && shortlist && (
          <div className="space-y-3">
            <p>
              Report date: {result.reportDate} · {rows.length} catalog products screened. Diagnostic
              credit conditions only; no eligibility conclusion or saved strategy. Estimates, when
              available, describe reviewed historical cohorts. Refresh after any evidence or policy
              change. Evidence ranks use distinct documented credit areas met; unknown and
              unapproved criteria earn no credit.
            </p>
            <div className="rounded border p-3">
              <p className="font-semibold">Full-catalog screening coverage</p>
              <p className="text-xl font-semibold">
                {rows.length}/{result.catalogCount} products ·{" "}
                {result.catalogCount ? ((rows.length / result.catalogCount) * 100).toFixed(1) : "0"}
                %
              </p>
              <p className="text-xs text-muted-foreground">
                {rows.filter((row) => row.manualReviewReason !== null).length} routed to manual
                review. Coverage measures screening dispositions, not approved underwriting rules,
                lender eligibility or approval odds.
              </p>
            </div>
            <label className="flex items-start gap-2">
              <input
                type="checkbox"
                checked={individual}
                onChange={(event) => setIndividual(event.target.checked)}
              />
              Show hypothetical single-applicant scenario (not an assertion of application type).
            </label>
            <p className="text-muted-foreground">
              {individual
                ? "Individual-only rules are compared conditionally using this report. Joint eligibility is not assessed."
                : "Application type remains unknown. Individual- and joint-only rules are not treated as satisfied."}
            </p>
            {result.warnings.length > 0 && <p role="alert">{result.warnings.join(" ")}</p>}
            {result.creditProfile && (
              <details className="rounded border p-3">
                <summary className="cursor-pointer font-medium">
                  Credit profile used for these recommendations
                </summary>
                <p className="mt-2 text-xs text-muted-foreground">
                  Verified readings from the selected report only. Unknown values remain unknown.
                  These counts describe report fields, not lender eligibility or approval odds.
                </p>
                <div className="mt-2 grid gap-2 lg:grid-cols-3">
                  {result.creditProfile.map((profile) => (
                    <div key={profile.bureau} className="rounded border p-2">
                      <h4 className="font-semibold capitalize">{profile.bureau}</h4>
                      <p className="text-xs text-muted-foreground">
                        {profile.verifiedSummaryCount}/{profile.totalSummaryCount} summary fields
                        available
                      </p>
                      <dl className="mt-2 space-y-1 text-xs">
                        {profile.scores.length === 0 && <p>No verified modeled score.</p>}
                        {profile.scores.map((score) => (
                          <div key={score.model} className="flex justify-between gap-2">
                            <dt>{score.model}</dt>
                            <dd>{score.value ?? "Unknown"}</dd>
                          </div>
                        ))}
                        {profile.summaries
                          .filter(
                            (field) =>
                              !coreOnly ||
                              ["collections_count", "chargeoffs_count"].includes(field.key),
                          )
                          .map((field) => (
                            <div key={field.key} className="flex justify-between gap-2">
                              <dt>{field.label}</dt>
                              <dd>{field.value ?? "Unknown"}</dd>
                            </div>
                          ))}
                        <div className="flex justify-between gap-2">
                          <dt>Independently attested owned revolving utilization</dt>
                          <dd>
                            {profile.attestedOwnedUtilization == null
                              ? "Unknown"
                              : `${profile.attestedOwnedUtilization.toFixed(2)}%`}
                          </dd>
                        </div>
                      </dl>
                      <h5 className="mt-3 font-medium">Attested account characteristics</h5>
                      <p className="text-xs text-muted-foreground">
                        Diagnostic only until an exact lender rule or validated prediction uses
                        these characteristics.
                      </p>
                      {profile.characteristics ? (
                        <dl className="mt-2 space-y-1 text-xs">
                          {[
                            ["Account count", profile.characteristics.accountCount],
                            ["Oldest account (months)", profile.characteristics.oldestMonths],
                            ["Average account age (months)", profile.characteristics.averageMonths],
                            ["New accounts (3 mo)", profile.characteristics.newAccounts3mo],
                            ["New accounts (6 mo)", profile.characteristics.newAccounts6mo],
                            ["New accounts (12 mo)", profile.characteristics.newAccounts12mo],
                            ["New accounts (24 mo)", profile.characteristics.newAccounts24mo],
                            [
                              "Owned revolving accounts",
                              profile.characteristics.ownedOpenRevolvingCount,
                            ],
                            [
                              "Total existing owned revolving limits",
                              profile.characteristics.ownedRevolvingTotalLimit,
                            ],
                            [
                              "Highest existing owned revolving limit",
                              profile.characteristics.ownedRevolvingHighestLimit,
                            ],
                            [
                              "Average existing owned revolving limit",
                              profile.characteristics.ownedRevolvingAverageLimit,
                            ],
                            [
                              "Owned revolving balance",
                              profile.characteristics.ownedRevolvingBalance,
                            ],
                          ].map(([label, value]) => (
                            <div key={label} className="flex justify-between gap-2">
                              <dt>{label}</dt>
                              <dd>{value ?? "Unknown"}</dd>
                            </div>
                          ))}
                        </dl>
                      ) : (
                        <p className="text-xs">Unknown: full bureau population not attested.</p>
                      )}
                    </div>
                  ))}
                </div>
              </details>
            )}
            <fieldset className="flex flex-wrap gap-2">
              <legend className="mb-2 font-medium">Product family</legend>
              {recommendationFamilies.map((item) => (
                <Button
                  key={item.key}
                  type="button"
                  size="sm"
                  variant={family === item.key ? "default" : "outline"}
                  aria-pressed={family === item.key}
                  onClick={() => {
                    setFamily(item.key);
                    setOrder("evidence");
                  }}
                >
                  {item.label}
                </Button>
              ))}
            </fieldset>
            <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
              {[
                ["Credit shortlist", shortlist.shortlist.length],
                ["Partial evidence", shortlist.review.length],
                ["Insufficient evidence", shortlist.insufficient.length],
                ["Condition not met", shortlist.unmet.length],
              ].map(([label, count]) => (
                <div key={label} className="rounded border p-2">
                  <p className="text-xs text-muted-foreground">{label}</p>
                  <p className="text-xl font-semibold">{count}</p>
                </div>
              ))}
            </div>
            {shortlist.shortlist.length > 0 && (
              <fieldset className="space-y-2 rounded border p-3">
                <legend className="px-1 font-medium">Recommendation display order</legend>
                <div className="flex flex-wrap gap-2">
                  <Button
                    type="button"
                    size="sm"
                    variant={ordering.appliedOrder === "evidence" ? "default" : "outline"}
                    aria-pressed={ordering.appliedOrder === "evidence"}
                    onClick={() => setOrder("evidence")}
                  >
                    Credit compatibility
                  </Button>
                  <Button
                    type="button"
                    size="sm"
                    disabled={!ordering.canOrderApproval}
                    variant={ordering.appliedOrder === "approval" ? "default" : "outline"}
                    aria-pressed={ordering.appliedOrder === "approval"}
                    onClick={() => setOrder("approval")}
                  >
                    Highest historical approval estimate
                  </Button>
                  <Button
                    type="button"
                    size="sm"
                    disabled={!ordering.canOrderFunding}
                    variant={ordering.appliedOrder === "funding" ? "default" : "outline"}
                    aria-pressed={ordering.appliedOrder === "funding"}
                    onClick={() => setOrder("funding")}
                  >
                    Highest estimated median funding
                  </Button>
                </div>
                <p className="text-xs text-muted-foreground">
                  {ordering.approvalCount} of {shortlist.shortlist.length} shortlisted products have
                  approval estimates; {ordering.fundingCount} have funding estimates. Missing
                  estimates are not zero. Funding ordering requires a single product type. Changing
                  display order does not change credit evidence ranks or eligibility.
                </p>
              </fieldset>
            )}
            <p className="text-xs text-muted-foreground">
              {coreOnly ? "Three-factor" : "Underwriting"} coverage for this category:{" "}
              {activeRuleProducts} of {shortlist.total} products have active rules;{" "}
              {researchedProducts} have saved research. Saved notes do not count as approved rules.
            </p>
            {shortlist.guidance.length > 0 && (
              <section className="space-y-2 rounded border p-3">
                <h3 className="font-semibold">Additional funding options worth exploring</h3>
                <p className="text-xs text-muted-foreground">
                  Reviewed lender score guidance aligns with available report scores. These are
                  advisory leads, not eligibility matches or approval predictions.
                </p>
                {shortlist.guidance.map(({ row, reasons, tier }) => (
                  <div key={row.product.id} className="rounded border p-2 text-sm">
                    <p className="font-medium">
                      {(row.product.lenders as { name: string } | null)?.name ?? "Lender unknown"} ·{" "}
                      {row.product.name}
                    </p>
                    <ProductResearchContext product={row.product} />
                    <p className="text-xs">{tier}</p>
                    {reasons.map((reason) => (
                      <p key={reason}>{reason}</p>
                    ))}
                    {row.advisoryContext?.map((context) => (
                      <p key={context} className="text-xs">
                        {context}
                      </p>
                    ))}
                    <p className="text-xs text-muted-foreground">
                      Other credit and financial requirements may be unknown.
                    </p>
                    {hasVerifiedApplicationUrl(row.product, new Date(row.researchSnapshotDate)) && (
                      <a
                        className="underline"
                        href={httpsSource(row.product.application_url)!}
                        target="_blank"
                        rel="noopener noreferrer"
                      >
                        Open verified lender application / rate-check page
                      </a>
                    )}
                  </div>
                ))}
              </section>
            )}
            {shortlist.total === 0 && <p>No products in this category.</p>}
            {shortlist.shortlist.length === 0 && (
              <p className="rounded border p-3">
                No evidence-backed credit shortlist for this category. Saved research, where
                available, is shown separately for exploration. Unranked products are not
                recommendations or denials.
              </p>
            )}
            {shortlist.shortlist.length > 0 && (
              <p className="font-medium">Credit shortlist: conditional comparisons, not offers</p>
            )}
            {shortlist.total > shortlist.shortlist.length && (
              <Button
                type="button"
                variant="outline"
                aria-expanded={showCatalog}
                onClick={() => {
                  setDiscovery(showCatalog && !researchOnly ? "hidden" : "all");
                }}
              >
                {showCatalog && !researchOnly ? "Hide" : "Show"} unranked products (
                {shortlist.total - shortlist.shortlist.length})
              </Button>
            )}
            {researchLeads.length > 0 && (
              <Button
                type="button"
                variant="outline"
                aria-pressed={showCatalog && researchOnly}
                onClick={() => {
                  setDiscovery(researchOnly ? "hidden" : "research");
                }}
              >
                {researchOnly ? "Hide" : "Browse"} unranked products with saved research (
                {researchLeads.length})
              </Button>
            )}
            {[
              ...ordering.ordered,
              ...(showCatalog
                ? (researchOnly ? researchLeads : unranked).map((row) => ({
                    row,
                    rank: null,
                    tied: false,
                  }))
                : []),
            ].map(({ row, rank, tied }) => (
              <article key={row.product.id} className="space-y-2 rounded border p-3">
                <p className="text-xs font-medium text-muted-foreground">
                  {rank === null
                    ? "Not ranked"
                    : `Credit evidence rank ${rank}${tied ? " (tied)" : ""}`}
                </p>
                <p className="font-semibold">
                  {(row.product.lenders as { name: string } | null)?.name ?? "Lender unknown"} ·{" "}
                  {row.product.name}
                </p>
                <ProductResearchContext product={row.product} />
                {row.advisoryContext?.map((context) => (
                  <p key={context} className="text-xs">
                    {context}
                  </p>
                ))}
                {row.manualReviewReason && (
                  <div className="rounded border p-2 text-xs">
                    <p className="font-semibold">Needs manual review</p>
                    <p>{row.manualReviewReason}</p>
                    <p>
                      Confirm the exact lender, channel and missing requirements before applying.
                    </p>
                  </div>
                )}
                <ReportEstimationSummary
                  kind={row.product.fundingEvidence.kind}
                  estimation={row.estimation}
                />
                {hasVerifiedApplicationUrl(row.product, new Date(row.researchSnapshotDate)) ? (
                  <div className="space-y-1 rounded border p-2 text-xs">
                    <a
                      className="font-medium underline"
                      href={httpsSource(row.product.application_url)!}
                      target="_blank"
                      rel="noopener noreferrer"
                    >
                      Open verified lender application / rate-check page
                    </a>
                    <p>
                      Destination last checked: {row.product.application_url_verified_on} ·{" "}
                      <a
                        className="underline"
                        href={httpsSource(row.product.application_url_source_url)!}
                        target="_blank"
                        rel="noopener noreferrer"
                      >
                        Destination source
                      </a>
                      . Confirm the current terms and inquiry disclosure. Nothing is submitted by
                      Loan Scout.
                    </p>
                  </div>
                ) : (
                  <div className="space-y-1 text-xs">
                    {row.product.application_url && (
                      <p>Saved application destination requires source review before use.</p>
                    )}
                    {httpsSource(row.product.official_url) && (
                      <a
                        className="underline"
                        href={httpsSource(row.product.official_url)!}
                        target="_blank"
                        rel="noopener noreferrer"
                      >
                        Open official product page (application and pull type not established)
                      </a>
                    )}
                  </div>
                )}
                {row.product.application_pull_risk && (
                  <div className="space-y-1 rounded border p-2 text-xs">
                    <p>Stored pull disclosure: {row.product.application_pull_risk}</p>
                    <p>Confirm the current application-stage disclosure before proceeding.</p>
                    {httpsSource(row.product.pull_risk_source_url) && (
                      <a
                        className="underline"
                        href={httpsSource(row.product.pull_risk_source_url)!}
                        target="_blank"
                        rel="noopener noreferrer"
                      >
                        Disclosure source
                      </a>
                    )}
                  </div>
                )}
                <p className="text-xs text-muted-foreground">
                  {row.compatibility.met.length} of{" "}
                  {row.compatibility.met.length +
                    row.compatibility.partial.length +
                    row.compatibility.unknown.length +
                    row.compatibility.unmet.length +
                    row.compatibility.notDocumented.length}{" "}
                  tracked credit areas met; this is not an approval percentage.
                </p>
                {row.creditEvidence && (
                  <div className="grid grid-cols-2 gap-2 text-xs">
                    <div className="rounded border p-2">
                      <p>Documented credit-area coverage</p>
                      <p className="font-semibold">
                        {row.creditEvidence.documentedCoveragePct ?? "Unknown"}%
                      </p>
                    </div>
                    <div className="rounded border p-2">
                      <p>Resolved credit-area coverage</p>
                      <p className="font-semibold">
                        {row.creditEvidence.resolvedCoveragePct ?? "Unknown"}%
                      </p>
                    </div>
                  </div>
                )}
                {row.bureauReferences && row.bureauReferences.length > 0 && (
                  <details className="rounded border p-2 text-xs">
                    <summary className="cursor-pointer font-medium">
                      Compare requirements with unspecified bureau
                    </summary>
                    <p>
                      Hypothetical comparisons only. The lender's actual bureau is unknown. These
                      results do not change the ranking or establish eligibility.
                    </p>
                    {row.bureauReferences.map((reference) => (
                      <div key={reference.ruleId} className="mt-2 border-t pt-2">
                        <p className="font-medium">{reference.ruleKey.replaceAll("_", " ")}</p>
                        {reference.comparisons.map((comparison) => (
                          <p key={comparison.bureau}>
                            {comparison.bureau}: {comparison.observed} vs {comparison.required} ·{" "}
                            {comparison.outcome}
                          </p>
                        ))}
                      </div>
                    ))}
                  </details>
                )}
                {row.fundingContext?.some((entry) => entry.amount != null) && (
                  <details className="rounded border p-2 text-xs">
                    <summary className="cursor-pointer font-medium">
                      Report-based amount reference
                    </summary>
                    <p>
                      Existing report amounts only, not an expected offer or affordable request. For
                      personal loans, the revolving balance is a hypothetical full payoff target,
                      not an assumption about loan purpose. Bureau balances are never added
                      together.
                    </p>
                    {row.fundingContext.map((entry) => (
                      <p key={entry.bureau}>
                        {entry.bureau} ·{" "}
                        {entry.reference === "reported_balance"
                          ? "Reported owned revolving balance"
                          : "Highest existing owned revolving limit"}
                        : {entry.amount == null ? "Unknown" : money(entry.amount)} ·{" "}
                        {entry.comparison === "unknown"
                          ? "Catalog comparison unavailable"
                          : entry.comparison.replaceAll("_", " ")}
                      </p>
                    ))}
                  </details>
                )}
                {row.product.fundingEvidence.catalogBounds && (
                  <p className="text-xs text-muted-foreground">
                    Published range: {money(row.product.fundingEvidence.catalogBounds.min)} to{" "}
                    {money(row.product.fundingEvidence.catalogBounds.max)}. Not an estimated offer.
                  </p>
                )}
                {!row.product.fundingEvidence.catalogBounds &&
                  row.product.storedFundingReference && (
                    <div className="rounded border p-2 text-xs">
                      <p className="font-medium">Stored funding reference (not an offer)</p>
                      <p>
                        Minimum:{" "}
                        {row.product.storedFundingReference.min == null
                          ? "Unknown"
                          : money(row.product.storedFundingReference.min)}
                        {" · Maximum: "}
                        {row.product.storedFundingReference.max == null
                          ? "Unknown"
                          : money(row.product.storedFundingReference.max)}
                      </p>
                      <p>
                        Incomplete or not established as current. Last recorded check:{" "}
                        {row.product.storedFundingReference.checked ?? "Unknown"}.
                      </p>
                      {httpsSource(row.product.storedFundingReference.source) && (
                        <a
                          className="underline"
                          href={httpsSource(row.product.storedFundingReference.source)!}
                          target="_blank"
                          rel="noopener noreferrer"
                        >
                          Stored catalog source
                        </a>
                      )}
                    </div>
                  )}
                {row.researchReviewDue > 0 && (
                  <p className="text-xs">
                    {row.researchReviewDue} saved research item(s) require source review.
                  </p>
                )}
                {row.storedReferences?.map((reference) => (
                  <div key={reference.id} className="space-y-1 rounded border p-2 text-xs">
                    <p className="font-medium">
                      {reference.label}:{" "}
                      {"comparison" in reference && reference.comparison === "gt" ? "above " : ""}
                      {reference.threshold}
                    </p>
                    {reference.readings.map((reading) => (
                      <p key={`${reading.bureau}-${reading.label}`}>
                        {reading.bureau} · {reading.label}: {reading.value ?? "Unknown"}
                        {reference.ruleKey === "min_score" && reading.value != null && (
                          <>
                            {" "}
                            ·{" "}
                            {"comparison" in reference
                              ? reference.comparison === "gt"
                                ? reading.value > reference.threshold
                                  ? "Above typical reference"
                                  : "At or below typical reference"
                                : reading.value >= reference.threshold
                                  ? "At or above typical reference"
                                  : "Below typical reference"
                              : reading.value >= reference.threshold
                                ? "At or above published reference"
                                : "Below published reference"}
                          </>
                        )}
                      </p>
                    ))}
                    {reference.readings.length === 0 && <p>No comparable reading.</p>}
                    <p>{reference.limitation} Reference only; not an approval prediction.</p>
                    {"sourceUrl" in reference && typeof reference.sourceUrl === "string" && (
                      <a
                        className="underline"
                        href={reference.sourceUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                      >
                        Official score guidance
                      </a>
                    )}
                  </div>
                ))}
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  aria-expanded={researchProduct === row.product.id}
                  onClick={() =>
                    setResearchProduct((id) => (id === row.product.id ? null : row.product.id))
                  }
                >
                  {researchProduct === row.product.id ? "Hide" : "View"} stored research
                  {row.storedResearchCount > 0 ? ` (${row.storedResearchCount} saved)` : ""}
                </Button>
                {researchProduct === row.product.id && (
                  <StoredProductResearch
                    key={row.product.id}
                    items={row.storedResearch ?? []}
                    productId={row.product.id}
                    snapshotDate={row.researchSnapshotDate}
                  />
                )}
                <details className="rounded border p-2">
                  <summary className="cursor-pointer">
                    {row.product.product_type.replaceAll("_", " ")} ·{" "}
                    {row.compatibility.group === 3
                      ? "Documented credit condition not met"
                      : row.compatibility.group === 0
                        ? "Documented credit areas met"
                        : row.compatibility.group === 1
                          ? "Partial supporting credit evidence"
                          : "Insufficient evaluated credit evidence"}
                    {" · "}
                    {row.compatibility.met.length} distinct credit areas met
                  </summary>
                  <p className="mt-2 text-muted-foreground">
                    {row.manualReviewReason ??
                      "Only the listed conditions were compared. Remaining requirements and research may be incomplete."}
                  </p>
                  <dl className="mt-2 space-y-1">
                    <div>
                      <dt className="inline font-medium">Met: </dt>
                      <dd className="inline">{row.compatibility.met.join(", ") || "None"}</dd>
                    </div>
                    <div>
                      <dt className="inline font-medium">Not met: </dt>
                      <dd className="inline">{row.compatibility.unmet.join(", ") || "None"}</dd>
                    </div>
                    <div>
                      <dt className="inline font-medium">Partial: </dt>
                      <dd className="inline">{row.compatibility.partial.join(", ") || "None"}</dd>
                    </div>
                    <div>
                      <dt className="inline font-medium">Unknown: </dt>
                      <dd className="inline">{row.compatibility.unknown.join(", ") || "None"}</dd>
                    </div>
                    <div>
                      <dt className="inline font-medium">No active primary rule in this area: </dt>
                      <dd className="inline">
                        {row.compatibility.notDocumented.join(", ") || "None"}
                      </dd>
                    </div>
                  </dl>
                  <p className="mt-2 text-muted-foreground">
                    Enforced requirements: {row.passes} individual conditions met / {row.failures}{" "}
                    not met / {row.unknowns} unknown. Conditional and advisory research checks do
                    not affect credit ranking.{" "}
                    {coreOnly
                      ? "Only the three selected factors are counted."
                      : "Non-report conditions are displayed separately."}
                  </p>
                  <dl className="mt-2 space-y-1 rounded border p-2">
                    <div>
                      <dt className="inline font-medium">Catalog amount range: </dt>
                      <dd className="inline">
                        {row.product.fundingEvidence.catalogBounds
                          ? `${money(row.product.fundingEvidence.catalogBounds.min)} to ${money(row.product.fundingEvidence.catalogBounds.max)}`
                          : "No current, complete catalog range."}
                      </dd>
                    </div>
                  </dl>
                  {row.product.fundingEvidence.catalogBounds && (
                    <p className="text-xs text-muted-foreground">
                      Catalog checked {row.product.fundingEvidence.catalogBounds.catalogVerifiedOn}.
                      Product-level range only, not an expected limit, suggested request or offer.
                      {httpsSource(row.product.fundingEvidence.catalogBounds.source) && (
                        <>
                          {" "}
                          <a
                            className="underline"
                            href={httpsSource(row.product.fundingEvidence.catalogBounds.source)!}
                            target="_blank"
                            rel="noopener noreferrer"
                          >
                            Catalog source
                          </a>
                        </>
                      )}
                    </p>
                  )}
                  {row.pending > 0 && (
                    <p className="text-muted-foreground">
                      {row.pending} primary research item(s) await owner review; not evaluated.
                    </p>
                  )}
                  {row.conditions.map((condition, index) => (
                    <div key={`${condition.rule_id}-${index}`} className="mt-2 border-t pt-2">
                      <b>{condition.label}</b> · {condition.outcome}
                      <p>
                        Required: {condition.required} · Observed: {condition.observed}
                      </p>
                      <p>{condition.explanation}</p>
                      <p className="text-xs text-muted-foreground">
                        {condition.source_title} · verified {condition.verified_on}
                        {httpsSource(condition.source_url) && (
                          <>
                            {" "}
                            ·{" "}
                            <a
                              className="underline"
                              href={httpsSource(condition.source_url)!}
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
                </details>
              </article>
            ))}
          </div>
        )}
      </CardContent>
    </Card>
  );
}

import { supabase } from "@/integrations/supabase/client";
import { loadPendingResearchReview, type StoredResearchCandidate } from "./pending-research";
import {
  storedCreditReference,
  storedReferenceFreshness,
  storedTypicalFicoReference,
} from "./stored-credit-reference";
import { attestedOwnedValue } from "./population-evidence";
import {
  isCoreCreditRule,
  latestTriMerge,
  screenReportProducts,
  triMergeFacts,
} from "./report-only-screening";
import type { Bureau, Rule } from "./match-engine";
import { reportFundingEvidence, storedFundingReference } from "./report-funding-evidence";
import { reportCreditProfile } from "./report-credit-profile";
import { attestedCreditCharacteristics } from "./attested-credit-characteristics";
import { reconcileAttestedPopulation } from "./reconcile-attested-population";
import { assertStableScreeningEvidence } from "./screening-evidence-consistency";
import {
  bureauComparisonReferences,
  creditEvidenceMetrics,
  reportFundingContext,
} from "./report-recommendation-comparisons";
import {
  reportEstimationPresentation,
  assessReportAggregateScope,
  type EstimationScopeReason,
} from "./report-estimation-integration";

async function readScreeningEvidence(clientId: string, now: Date) {
  const reports = await supabase
    .from("credit_reports")
    .select("id, extraction_status, report_date, created_at, report_type", { count: "exact" })
    .eq("client_id", clientId)
    .eq("report_type", "tri_merge");
  if (reports.error || reports.count == null || reports.count !== (reports.data?.length ?? 0))
    throw new Error("Tri-merge report inventory could not be completely loaded.");
  const report = latestTriMerge(reports.data ?? [], now);
  const [fields, products, rules, research] = await Promise.all([
    supabase
      .from("report_fields")
      .select(
        "report_id, bureau, field_key, score_model, value, needs_review, confidence, status",
        { count: "exact" },
      )
      .eq("client_id", clientId)
      .eq("report_id", report.id),
    supabase
      .from("lender_products")
      .select(
        "id, name, product_type, research_status, lenders(name), amount_kind, published_min_amount, published_max_amount, official_url, source_verified_on, channel_scope, application_url, application_url_source_url, application_url_verified_on, application_pull_risk, pull_risk_source_url",
        { count: "exact" },
      ),
    supabase.from("lender_rules").select("*", { count: "exact" }).eq("approval_status", "active"),
    loadPendingResearchReview(true),
  ]);
  if (
    [fields, products, rules].some(
      (result) =>
        result.error || result.count == null || result.count !== (result.data?.length ?? 0),
    )
  )
    throw new Error(
      "Report or lender evidence could not be completely loaded; no screening was produced.",
    );
  const populations: Partial<Record<Bureau, unknown>> = {};
  const attested: Partial<Record<Bureau, number>> = {};
  const characteristics: Partial<Record<Bureau, ReturnType<typeof attestedCreditCharacteristics>>> =
    {};
  await Promise.all(
    (["transunion", "experian", "equifax"] as const).map(async (bureau) => {
      const result = await supabase.rpc("bureau_population_evidence", {
        _report_id: report.id,
        _bureau: bureau,
      });
      if (result.error || !report.report_date) {
        populations[bureau] = null;
        return;
      }
      const snapshot = result.data as {
        fingerprint?: unknown;
        confirmed?: unknown;
        eligible?: unknown;
      } | null;
      populations[bureau] = {
        fingerprint: snapshot?.fingerprint ?? null,
        confirmed: snapshot?.confirmed ?? null,
        eligible: snapshot?.eligible ?? null,
      };
      const value = attestedOwnedValue(result.data, report.id, bureau, report.report_date);
      if (value != null) attested[bureau] = value;
      characteristics[bureau] = attestedCreditCharacteristics(
        result.data,
        report.id,
        bureau,
        report.report_date,
        now,
      );
    }),
  );
  return {
    report,
    reports: reports.data ?? [],
    fields: fields.data ?? [],
    products: products.data ?? [],
    rules: rules.data ?? [],
    research,
    populations: { snapshots: populations, attested, characteristics },
    attested,
    characteristics,
  };
}

/** Read-only staff screening. Recheck independent reads before presenting recommendations.
 * This detects observable changes; a transactional server snapshot is still preferable.
 */
export async function loadReportOnlyScreening(clientId: string) {
  const now = new Date();
  const first = await readScreeningEvidence(clientId, now);
  const second = await readScreeningEvidence(clientId, now);
  assertStableScreeningEvidence(first, second);
  const { report, fields, products, rules, research, attested, characteristics } = second;
  const reconciled = reconcileAttestedPopulation(
    triMergeFacts(report, fields, attested, now),
    characteristics,
  );
  const facts = reconciled.facts;
  const catalog = products.map((product) => ({
    ...product,
    fundingEvidence: reportFundingEvidence(product, now),
    storedFundingReference: storedFundingReference(product, now),
  }));
  const researchByProduct = new Map<string, Map<string, StoredResearchCandidate>>();
  for (const item of research) {
    if (!["pending", "kept_as_note"].includes(item.review_status)) continue;
    const items = researchByProduct.get(item.product_id) ?? new Map();
    items.set(item.id, item);
    researchByProduct.set(item.product_id, items);
  }
  const activeRules = rules as unknown as Rule[];
  const creditProfile = reportCreditProfile(facts).map((profile) => ({
    ...profile,
    characteristics: reconciled.characteristics[profile.bureau] ?? null,
  }));
  const screen = (scenario: "unknown" | "individual") =>
    screenReportProducts(catalog, activeRules, facts, now, research, scenario).map((row) => {
      const assessment = !row.screeningSupported
        ? { scope: null, reason: "product_scope_missing" as EstimationScopeReason }
        : row.product.fundingEvidence.kind === row.product.amount_kind
          ? assessReportAggregateScope(
              row.product,
              activeRules,
              creditProfile,
              scenario,
              row.conditions,
              now,
            )
          : { scope: null, reason: "funding_kind_mismatch" as EstimationScopeReason };
      const storedResearch = [...(researchByProduct.get(row.product.id)?.values() ?? [])].sort(
        (a, b) => a.id.localeCompare(b.id),
      );
      const researchReviewDue = storedResearch.filter(
        (candidate) => storedReferenceFreshness(candidate, now) === "review_due",
      ).length;
      const storedReferences = storedResearch.flatMap((candidate) => {
        // Only reviewed notes can influence advisory recommendation ranking.
        if (candidate.review_status !== "kept_as_note") return [];
        const reference =
          storedCreditReference(candidate, creditProfile, now) ??
          storedTypicalFicoReference(candidate, creditProfile, now);
        return reference ? [{ id: candidate.id, ...reference }] : [];
      });
      return {
        ...row,
        storedResearchCount: storedResearch.length,
        researchReviewDue,
        researchSnapshotDate: now.toISOString(),
        activeRuleCount: activeRules.filter((rule) => rule.product_id === row.product.id).length,
        activeCoreRuleCount: activeRules.filter(
          (rule) =>
            rule.product_id === row.product.id &&
            rule.source_tier === "verified_primary" &&
            isCoreCreditRule(rule.rule_key),
        ).length,
        storedResearch,
        storedReferences,
        advisoryContext: storedResearch
          .filter(
            (candidate) =>
              candidate.review_status === "kept_as_note" &&
              candidate.evidence_status === "primary_source_pending_owner" &&
              storedReferenceFreshness(candidate, now) === "within_review_window" &&
              /\b(?:DTI|debt.to.income|collections?|charge.off[s]?)\b/i.test(candidate.criterion),
          )
          .map(
            (candidate) =>
              candidate.criterion +
              " Confirm applicability with the lender; report-only screening cannot establish DTI or lender-specific repayment history.",
          ),
        creditEvidence: creditEvidenceMetrics(row.compatibility),
        bureauReferences: bureauComparisonReferences(
          row.screeningSupported
            ? activeRules.filter((rule) => rule.product_id === row.product.id)
            : [],
          row.conditions,
          { ...facts, applicationMode: scenario },
          now,
        ),
        fundingContext: reportFundingContext(
          row.product.product_type,
          creditProfile,
          row.product.fundingEvidence.catalogBounds,
        ),
        estimation: {
          ...reportEstimationPresentation(
            assessment.scope,
            now,
            undefined,
            row.product.fundingEvidence.catalogBounds,
          ),
          scopeReason: assessment.reason,
        },
      };
    });
  return {
    catalogCount: catalog.length,
    reportDate: report.report_date,
    warnings: facts.criticalWarnings,
    creditProfile,
    rows: screen("unknown"),
    individualScenario: screen("individual"),
  };
}

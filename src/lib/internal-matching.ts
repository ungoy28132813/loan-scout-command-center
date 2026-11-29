import { supabase } from "@/integrations/supabase/client";
import { loadFacts } from "@/lib/facts";
import { loadPendingResearchReview } from "@/lib/pending-research";
import { scopeProductsToGoal, type GoalType } from "@/lib/business-funding";
import {
  ENGINE_VERSION,
  evaluateCatalogProduct,
  compareMatchReadiness,
  type Rule,
} from "@/lib/match-engine";

/** Creates fresh internal draft runs after validated evidence changes. Never modifies or publishes snapshots. */
export async function recalculateInternalMatches(
  clientId: string,
): Promise<{ runs: number; goals: number }> {
  const { data: goals, error: goalError } = await supabase
    .from("funding_goals")
    .select("id, goal_type")
    .eq("client_id", clientId)
    .order("created_at");
  if (goalError) throw new Error(goalError.message);
  if (!goals?.length) return { runs: 0, goals: 0 };

  const [productsResult, rulesResult, research] = await Promise.all([
    supabase.from("lender_products").select("id, product_type, research_status"),
    supabase.from("lender_rules").select("*").eq("approval_status", "active"),
    loadPendingResearchReview(),
  ]);
  if (productsResult.error) throw new Error(productsResult.error.message);
  if (rulesResult.error) throw new Error(rulesResult.error.message);

  let runs = 0;
  for (const goal of goals) {
    const products = scopeProductsToGoal(
      productsResult.data ?? [],
      goal.goal_type as GoalType,
      false,
    );
    if (!products.length) continue;
    const facts = await loadFacts(clientId, goal.id);
    const warnings = [...facts.criticalWarnings];
    const evaluations = products.map((product) => ({
      product,
      evaluation: evaluateCatalogProduct(
        product,
        (rulesResult.data ?? []) as unknown as Rule[],
        facts,
        "strict",
        new Date(),
        research,
      ),
    }));
    evaluations.sort(
      (a, b) =>
        compareMatchReadiness(a.evaluation, b.evaluation) ||
        a.product.id.localeCompare(b.product.id),
    );
    const rows = evaluations.map(({ product, evaluation }, index) => ({
      product_id: product.id,
      status: evaluation.status,
      suitability_score: evaluation.score,
      conditions: {
        list: evaluation.conditions,
        summary: evaluation.summary,
        steps: evaluation.improvement_steps,
        pricing_assumption: evaluation.pricing_assumption,
      } as never,
      rank: index + 1,
    }));
    const { error: resultError } = await supabase.rpc("save_match_run_atomic", {
      _client_id: clientId,
      _goal_id: goal.id,
      _mode: "strict",
      _engine_version: ENGINE_VERSION,
      _critical_warnings: warnings,
      _results: rows,
    });
    if (resultError) throw new Error(resultError.message);
    runs++;
  }
  return { runs, goals: goals.length };
}

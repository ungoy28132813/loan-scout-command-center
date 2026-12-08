import { useQuery } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { loadPendingResearchReview } from "@/lib/pending-research";
import { QuickReportRecommendationResults } from "./QuickReportRecommendationResults";
import type { ParseResult } from "@/lib/credit-report-parser/types";
import type { Rule } from "@/lib/match-engine";
import { Button } from "@/components/ui/button";

async function readCatalog() {
  const [products, rules, research] = await Promise.all([
    supabase
      .from("lender_products")
      .select(
        "id, name, product_type, research_status, lenders(name), amount_kind, published_min_amount, published_max_amount, official_url, source_verified_on",
        { count: "exact" },
      ),
    supabase.from("lender_rules").select("*", { count: "exact" }).eq("approval_status", "active"),
    loadPendingResearchReview(true, true),
  ]);
  if (
    products.error ||
    rules.error ||
    products.count == null ||
    rules.count == null ||
    products.count !== (products.data?.length ?? 0) ||
    rules.count !== (rules.data?.length ?? 0) ||
    !products.data?.length
  )
    throw new Error("Complete lender catalog could not be loaded.");
  return { products: products.data, rules: (rules.data ?? []) as unknown as Rule[], research };
}

export function QuickReportRecommendations({ report }: { report: ParseResult }) {
  const catalog = useQuery({
    queryKey: ["quick-report-public-catalog"],
    queryFn: readCatalog,
    staleTime: 0,
  });
  if (catalog.isPending)
    return <p role="status">Comparing the credit report with the lender catalog…</p>;
  if (catalog.isError || !catalog.data) {
    return (
      <div role="alert" className="space-y-2 rounded border p-3 text-sm">
        Recommendations could not be loaded.
        <Button size="sm" variant="outline" onClick={() => void catalog.refetch()}>
          Retry
        </Button>
      </div>
    );
  }
  return (
    <QuickReportRecommendationResults
      report={report}
      products={catalog.data.products}
      rules={catalog.data.rules}
      research={catalog.data.research}
    />
  );
}

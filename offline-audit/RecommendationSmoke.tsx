import { useState } from "react";
import { extractFileForIntake } from "@/lib/credit-report-parser/extract";
import type { ParseResult } from "@/lib/credit-report-parser/types";
import { QuickReportRecommendationResults } from "@/components/client/QuickReportRecommendationResults";
import type { QuickProduct } from "@/lib/quick-report-recommendations";
import snapshot from "@/lib/research-context-snapshot.json";

const products: QuickProduct[] = [
  {
    id: "synthetic-card",
    name: "Synthetic test card",
    product_type: "credit_card",
    research_status: "verified",
    lenders: { name: "Synthetic test lender" },
    amount_kind: "credit_limit",
    published_min_amount: 1000,
    published_max_amount: 6500,
    official_url: "https://example.com/synthetic",
    source_verified_on: "2026-06-15",
  },
];

// Public catalog identity fixtures only. No active rules, applicant data or inferred bounds.
const catalogFixtures: QuickProduct[] = snapshot.products.map((product) => ({
  id: product.id,
  name: product.name,
  product_type: product.type,
  research_status: null,
  lenders: { name: product.lender },
  amount_kind: ["personal_loan", "business_loan"].includes(product.type)
    ? "loan_cash"
    : product.type === "credit_card_feature"
      ? "available_credit"
      : "credit_limit",
  published_min_amount: null,
  published_max_amount: null,
  official_url: null,
  source_verified_on: null,
}));

export function RecommendationSmoke() {
  const catalogCheck = new URLSearchParams(window.location.search).has("catalog-context-check");
  const [report, setReport] = useState<ParseResult | null>(null);
  const [status, setStatus] = useState("Choose a synthetic test PDF");
  return (
    <main>
      <h1>Synthetic recommendation smoke only</h1>
      <input
        type="file"
        accept="application/pdf"
        aria-label="Synthetic credit report"
        onChange={async (event) => {
          const file = event.target.files?.[0];
          if (!file) return;
          setReport(null);
          setStatus("Reading");
          try {
            const intake = await extractFileForIntake(await file.arrayBuffer());
            setReport(intake.result);
            setStatus("Read complete");
          } catch {
            setStatus("Synthetic extraction failed");
          }
        }}
      />
      <p role="status">{status}</p>
      {report && (
        <QuickReportRecommendationResults
          report={report}
          products={catalogCheck ? catalogFixtures : products}
          rules={[]}
          research={[]}
          now={new Date(catalogCheck ? "2026-12-08T12:00:00Z" : "2026-07-01T12:00:00Z")}
        />
      )}
    </main>
  );
}

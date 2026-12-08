import { useState } from "react";
import { extractFileForIntake } from "@/lib/credit-report-parser/extract";
import type { ParseResult } from "@/lib/credit-report-parser/types";
import { QuickReportRecommendationResults } from "@/components/client/QuickReportRecommendationResults";
import type { QuickProduct } from "@/lib/quick-report-recommendations";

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

export function RecommendationSmoke() {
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
          products={products}
          rules={[]}
          research={[]}
          now={new Date("2026-07-01T12:00:00Z")}
        />
      )}
    </main>
  );
}

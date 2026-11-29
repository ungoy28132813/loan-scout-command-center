import { useState } from "react";
import { Button } from "@/components/ui/button";
import type { IntakeExtraction } from "@/lib/credit-report-parser/intake";
import { MAX_BYTES } from "@/lib/credit-report-parser/pdf";
import {
  compareReportReadings,
  type SourceComparison,
} from "@/lib/credit-report-parser/source-comparison";

export function ConvertedHtmlPreview() {
  const [reading, setReading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [preview, setPreview] = useState<IntakeExtraction | null>(null);
  const [comparison, setComparison] = useState<SourceComparison | null>(null);

  async function read(file?: File) {
    if (!file || reading) return;
    setPreview(null);
    setComparison(null);
    setError(null);
    if (file.size > MAX_BYTES) {
      setError("HTML must be 25 MB or smaller.");
      return;
    }
    setReading(true);
    try {
      const { extractConvertedHtmlPreview } =
        await import("@/lib/credit-report-parser/converted-html");
      setPreview(extractConvertedHtmlPreview(await file.text()));
    } catch {
      setError(
        "Could not read this converted HTML. Use the supported PDF-derived export or original PDF.",
      );
    } finally {
      setReading(false);
    }
  }

  async function comparePdf(file?: File) {
    if (!file || !preview || reading) return;
    setComparison(null);
    setError(null);
    if (file.size > MAX_BYTES) {
      setError("PDF must be 25 MB or smaller.");
      return;
    }
    setReading(true);
    try {
      const { extractFileForIntake } = await import("@/lib/credit-report-parser/save");
      const pdf = await extractFileForIntake(await file.arrayBuffer());
      setComparison(compareReportReadings(pdf.result, preview.result));
    } catch {
      setError("Could not compare this PDF. Review the original report.");
    } finally {
      setReading(false);
    }
  }

  return (
    <section className="space-y-2 rounded-md border p-3" aria-label="Local converted HTML preview">
      <p className="text-sm font-medium">Converted HTML preview (local only)</p>
      <p className="text-xs text-muted-foreground">
        Compare supported PDF-derived HTML readings before uploading the original PDF. This preview
        does not create a client, upload a document, save facts, run matching, or verify the report.
        Native SmartCredit website HTML is not supported yet.
      </p>
      <input
        aria-label="Choose converted HTML report"
        type="file"
        accept=".html,.htm,text/html"
        disabled={reading}
        className="block max-w-full text-xs"
        onChange={(event) => {
          const file = event.currentTarget.files?.[0];
          event.currentTarget.value = "";
          void read(file);
        }}
      />
      {reading && <p role="status">Reading HTML locally…</p>}
      {error && (
        <p role="alert" className="text-sm text-destructive">
          {error}
        </p>
      )}
      {preview && (
        <div className="space-y-2 text-sm" role="status">
          <p>
            {preview.result.pageCount} pages · {preview.result.scores.length} scores ·{" "}
            {preview.result.tradelines.length} bureau account entries
          </p>
          <p>
            Account totals: {preview.crossFoot.accountsReconciled ? "Reconciled" : "Review needed"}
          </p>
          <p>Balances: {preview.crossFoot.balancesReconciled ? "Reconciled" : "Review needed"}</p>
          <p>Inquiries: {preview.crossFoot.inquiriesReconciled ? "Reconciled" : "Review needed"}</p>
          <p>Unverified. Payment-grid colors are not sampled from HTML. Review the original PDF.</p>
          <label className="block">
            Compare with original PDF (local only)
            <input
              type="file"
              accept="application/pdf,.pdf"
              disabled={reading}
              className="block max-w-full text-xs"
              onChange={(event) => {
                const file = event.currentTarget.files?.[0];
                event.currentTarget.value = "";
                void comparePdf(file);
              }}
            />
          </label>
          {comparison && (
            <div className="rounded-md border p-2" role="status">
              <p>Matching known readings: {comparison.matched}</p>
              <p>Conflicting readings: {comparison.conflicts}</p>
              <p>Unknown in both: {comparison.unknown}</p>
              <p>Missing or duplicate groups: {comparison.missingOrDuplicate}</p>
              <p>Agreement is not independent verification or proof of account identity.</p>
            </div>
          )}
          <Button
            size="sm"
            variant="outline"
            disabled={reading}
            onClick={() => {
              setPreview(null);
              setComparison(null);
              setError(null);
            }}
          >
            Clear local preview
          </Button>
        </div>
      )}
    </section>
  );
}

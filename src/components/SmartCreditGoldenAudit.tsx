import { useState } from "react";
import { Button } from "@/components/ui/button";
import { MAX_BYTES } from "@/lib/credit-report-parser/pdf";
import type { SourceSpan } from "@/lib/credit-report-parser/coordinates";
import {
  compareGolden,
  parseGoldenLabels,
  summarizeGoldenCorpus,
  type GoldenCounts,
} from "@/lib/credit-report-parser/golden-audit";

interface LocalRun {
  fingerprint: string;
  counts: GoldenCounts;
  elapsedMs: number;
  parserVersion: string;
  sourceKeys: number;
  sourceSpans: number;
  knownWithoutSource: number;
}

/** Owner-only, entirely local. The selected files and their values are never uploaded or saved. */
export function SmartCreditGoldenAudit() {
  const [pdf, setPdf] = useState<File | null>(null);
  const [labels, setLabels] = useState<File | null>(null);
  const [running, setRunning] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [runs, setRuns] = useState<LocalRun[]>([]);
  const [locations, setLocations] = useState<Record<string, SourceSpan[]>>({});
  const [filter, setFilter] = useState("");

  async function run() {
    if (!pdf || !labels || running) return;
    if (pdf.size > MAX_BYTES || labels.size > MAX_BYTES) {
      setError("Each file must be 25 MB or smaller.");
      return;
    }
    setRunning(true);
    setError(null);
    setLocations({});
    setFilter("");
    try {
      const labelFile = parseGoldenLabels(JSON.parse(await labels.text()) as unknown);
      const buffer = await pdf.arrayBuffer();
      const digest = await crypto.subtle.digest("SHA-256", buffer);
      const fingerprint = Array.from(new Uint8Array(digest))
        .map((byte) => byte.toString(16).padStart(2, "0"))
        .join("");
      if (fingerprint !== labelFile.pdfSha256) {
        setError("The labels do not belong to this exact PDF.");
        return;
      }
      const { extractFileForIntake } = await import("@/lib/credit-report-parser/extract");
      const start = performance.now();
      const read = await extractFileForIntake(buffer, undefined, {
        captureAudit: true,
        textOnly: true,
      });
      const elapsedMs = performance.now() - start;
      if (
        !read.audit ||
        read.result.provider !== "smartcredit" ||
        read.result.ocrUsed ||
        !read.crossFoot.noOcrOrTruncation
      ) {
        setError("This PDF lacks a complete SmartCredit coordinate read. Review the original.");
        return;
      }
      const audit = read.audit;
      const result: LocalRun = {
        fingerprint,
        counts: compareGolden(labelFile.readings, audit.readings),
        elapsedMs,
        parserVersion: read.result.parserVersion,
        sourceKeys: Object.keys(audit.locations).length,
        sourceSpans: Object.values(audit.locations).reduce((sum, spans) => sum + spans.length, 0),
        knownWithoutSource: Object.entries(audit.readings).filter(
          ([key, value]) => value !== null && !audit.locations[key]?.length,
        ).length,
      };
      setRuns((previous) => [...previous.filter((row) => row.fingerprint !== fingerprint), result]);
      setLocations(audit.locations);
      setPdf(null);
      setLabels(null);
    } catch {
      setError("Local verification failed. Check the PDF and independently prepared JSON labels.");
    } finally {
      setRunning(false);
    }
  }

  const summary = summarizeGoldenCorpus(runs.map((row) => row.counts));
  return (
    <section
      className="space-y-2 rounded-md border p-3"
      aria-label="SmartCredit PDF accuracy audit"
    >
      <p className="text-sm font-medium">SmartCredit PDF accuracy audit (local only)</p>
      <p className="text-xs text-muted-foreground">
        Compare the original PDF with independently transcribed labels bound to its SHA-256 hash.
        Neither file is uploaded. Counts, timing and value-free source spans remain in this session.
        This is a sample measurement, not proof of accuracy on future reports.
      </p>
      <label className="block text-xs">
        Original SmartCredit PDF {pdf ? "(selected)" : ""}
        <input
          type="file"
          accept=".pdf,application/pdf"
          disabled={running}
          className="block max-w-full"
          onChange={(event) => {
            setPdf(event.currentTarget.files?.[0] ?? null);
            event.currentTarget.value = "";
          }}
        />
      </label>
      <label className="block text-xs">
        Independent golden labels JSON {labels ? "(selected)" : ""}
        <input
          type="file"
          accept=".json,application/json"
          disabled={running}
          className="block max-w-full"
          onChange={(event) => {
            setLabels(event.currentTarget.files?.[0] ?? null);
            event.currentTarget.value = "";
          }}
        />
      </label>
      <div className="flex flex-wrap gap-2">
        <Button size="sm" disabled={!pdf || !labels || running} onClick={() => void run()}>
          {running ? "Checking locally…" : "Run independent accuracy check"}
        </Button>
        <Button
          size="sm"
          variant="outline"
          disabled={running}
          onClick={() => {
            setRuns([]);
            setLocations({});
            setFilter("");
            setPdf(null);
            setLabels(null);
            setError(null);
          }}
        >
          Clear audit session
        </Button>
      </div>
      {error && (
        <p role="alert" className="text-xs text-destructive">
          {error}
        </p>
      )}
      {runs.length > 0 && (
        <div className="space-y-1 rounded-md border p-2 text-xs" role="status">
          <p>Distinct PDFs: {summary.reports}</p>
          <Button
            size="sm"
            variant="outline"
            onClick={() => {
              const safe = {
                schemaVersion: 1,
                scope: "sample-underwriting-field-audit",
                ...summary,
                runs: runs.map(
                  ({
                    counts,
                    elapsedMs,
                    parserVersion,
                    sourceKeys,
                    sourceSpans,
                    knownWithoutSource,
                  }) => ({
                    counts,
                    elapsedMs: Math.round(elapsedMs),
                    parserVersion,
                    sourceKeys,
                    sourceSpans,
                    knownWithoutSource,
                  }),
                ),
              };
              const url = URL.createObjectURL(
                new Blob([JSON.stringify(safe, null, 2)], { type: "application/json" }),
              );
              const anchor = document.createElement("a");
              anchor.href = url;
              anchor.download = "smartcredit-counts-only.json";
              anchor.click();
              setTimeout(() => URL.revokeObjectURL(url), 1000);
            }}
          >
            Export counts-only results
          </Button>
          <p>Correct known fields: {summary.matchedKnown}</p>
          <p>Explicit unknowns agreeing: {summary.matchedUnknown} (not accuracy credit)</p>
          <p>Incorrect: {summary.mismatches}</p>
          <p>Missing: {summary.missing}</p>
          <p>Unexpected: {summary.unexpected}</p>
          <p>
            Measured accuracy:{" "}
            {summary.accuracy === null ? "Unknown" : (summary.accuracy * 100).toFixed(3) + "%"}
          </p>
          <p>{summary.targetMet ? "Sample target met" : "99.9% sample target not established"}</p>
          {runs.map((row, index) => (
            <p key={row.fingerprint}>
              Report {index + 1}: {row.parserVersion}, {Math.round(row.elapsedMs)} ms,{" "}
              {row.sourceKeys} source keys, {row.sourceSpans} span references,{" "}
              {row.knownWithoutSource} known readings without a source span
            </p>
          ))}
        </div>
      )}
      {Object.keys(locations).length > 0 && (
        <details className="space-y-2 text-xs">
          <summary>Inspect PDF source locations from the last audit</summary>
          <input
            aria-label="Filter source field keys"
            className="w-full rounded-md border bg-background p-2"
            placeholder="Search a field key, e.g. scores/transunion"
            value={filter}
            onChange={(event) => setFilter(event.target.value)}
          />
          <p>First 25 matching field keys. PDF coordinates are text baselines, not glyph boxes.</p>
          <div className="max-h-64 space-y-2 overflow-auto">
            {Object.entries(locations)
              .filter(([key]) => key.toLowerCase().includes(filter.toLowerCase()))
              .slice(0, 25)
              .map(([key, spans]) => (
                <div key={key} className="break-all">
                  <p className="font-medium">{key}</p>
                  <p>
                    {spans
                      .slice(0, 10)
                      .map(
                        (span) =>
                          `p${span.page} x${span.x.toFixed(1)} y${span.y.toFixed(1)} w${span.width.toFixed(1)}`,
                      )
                      .join("; ")}
                    {spans.length > 10 ? ` (+${spans.length - 10} spans)` : ""}
                  </p>
                </div>
              ))}
          </div>
        </details>
      )}
    </section>
  );
}

/** Shared browser-only extraction pipeline. No authentication, database or storage dependency. */
import type { ParseResult } from "./types";
import { evaluateCrossFoot, extractSuggestedName, type IntakeExtraction } from "./intake";

export type ReadProgress = (done: number, total: number, stage?: "text" | "ocr") => void;

export async function extractFile(
  buf: ArrayBuffer,
  onProgress?: ReadProgress,
): Promise<ParseResult> {
  const { result } = await extractFileForIntake(buf, onProgress);
  return result;
}

export async function extractFileForIntake(
  buf: ArrayBuffer,
  onProgress?: ReadProgress,
  options?: { captureAudit?: boolean; textOnly?: boolean },
): Promise<IntakeExtraction> {
  const [
    { extractPdfText, samplePaymentGridColors },
    { hasTextLayer },
    { parseReportText },
    { parseCoordinates },
    { coordinateToParseResult },
    { buildBureauProfiles },
    { auditLocations, compareCoordinateRetry, coordinateReadings, matchingReadings },
  ] = await Promise.all([
    import("./pdf"),
    import("./detect"),
    import("./parse"),
    import("./coordinates"),
    import("./smartcredit-adapter"),
    import("./credit-profile"),
    import("./golden-audit"),
  ]);
  // pdf.js transfers each input to its worker, detaching that buffer.
  const ocrBuffer = buf.slice(0);
  const coordinateBuffer = buf.slice(0);
  const text = await extractPdfText(buf, (done, total) => onProgress?.(done, total, "text"));
  const originalHasTextLayer = hasTextLayer(text.pages);
  const needsOcr = text.pages
    .filter((page) => page.lines.join("").replace(/\s/g, "").length < 10)
    .map((page) => page.page);

  // Text-based SmartCredit layouts use positioned cells, not visual-line whitespace.
  // Mixed/scanned reports retain the existing local-OCR and conservative line-parser path.
  if (originalHasTextLayer && needsOcr.length === 0) {
    const coordinate = parseCoordinates(text.positionedPages);
    if (coordinate.recognized) {
      const preliminary = coordinateToParseResult(coordinate, {
        pageCount: text.pages.length,
        truncated: text.truncated,
      });
      const initial = evaluateCrossFoot(preliminary, coordinate, text.truncated);
      let retry: "not_needed" | "agreement" | "conflict" = "not_needed";
      if (
        !text.truncated &&
        (!initial.noStructuralConflicts ||
          !initial.reportDateValid ||
          !initial.accountsReconciled ||
          !initial.balancesReconciled ||
          !initial.paymentsReconciled ||
          !initial.inquiriesReconciled ||
          !initial.scoresReady)
      ) {
        // One alternate row grouping only. Never choose a more favorable reading.
        retry = compareCoordinateRetry(coordinate, parseCoordinates(text.positionedPages, 2.5));
        coordinate.warnings.push(
          retry === "conflict"
            ? "Alternate PDF geometry read conflicts with the primary read; staff review required."
            : "Alternate PDF geometry read agreed; unresolved primary checks still require review.",
        );
      }
      const cells = coordinate.tradelines.flatMap((tradeline) =>
        Object.values(tradeline.paymentHistory2Years).flatMap((history) => history ?? []),
      );
      try {
        await samplePaymentGridColors(coordinateBuffer, cells);
      } catch {
        for (const cell of cells) cell.status = null;
        try {
          // The unused OCR copy is intact on this text-only path.
          await samplePaymentGridColors(ocrBuffer, cells);
          coordinate.warnings.push("Payment-grid rendering needed a retry; staff review required.");
        } catch {
          for (const cell of cells) cell.status = null;
          coordinate.warnings.push(
            "Payment-grid colors could not be sampled; text fields were retained and color-only checks stay Unknown.",
          );
        }
      }
      const result = coordinateToParseResult(coordinate, {
        pageCount: text.pages.length,
        truncated: text.truncated,
      });
      if (retry === "conflict") {
        for (const item of [...result.scores, ...result.fields]) {
          item.needsReview = true;
          item.confidence = "low";
        }
        for (const account of result.tradelines) {
          account.needsReview = true;
          delete account.metadata;
          delete account.partialPlanningLimit;
        }
        result.status = "partial";
      }
      if (result.diagnostics) result.diagnostics.geometryRetry = retry;
      const { suggestedName, nameConflict } = extractSuggestedName(coordinate, text.pages);
      const crossFoot = evaluateCrossFoot(result, coordinate, text.truncated);
      return {
        result,
        suggestedName,
        nameConflict,
        crossFoot,
        profile: buildBureauProfiles(coordinate, crossFoot),
        ...(options?.captureAudit
          ? {
              audit: {
                readings: { ...coordinateReadings(coordinate), ...matchingReadings(result) },
                locations: auditLocations(coordinate, result),
              },
            }
          : {}),
      };
    }
  }

  if (options?.textOnly)
    throw new Error(
      "A complete text-layer SmartCredit coordinate read is required for this audit.",
    );

  let pages = text.pages;
  let ocrPages: number[] = [];
  let ocrTruncated = false;
  if (needsOcr.length) {
    const { ocrPdfPages } = await import("./ocr");
    const ocr = await ocrPdfPages(ocrBuffer, needsOcr, (done, total) =>
      onProgress?.(done, total, "ocr"),
    );
    const byPage = new Map(ocr.pages.map((page) => [page.page, page]));
    pages = text.pages.map((page) => byPage.get(page.page) ?? page);
    ocrPages = ocr.pages.map((page) => page.page);
    ocrTruncated = ocr.skippedPages > 0;
  }
  const result = parseReportText(pages, {
    truncated: text.truncated,
    originalHasTextLayer,
    ocrPages,
    ocrTruncated,
  });
  const { suggestedName, nameConflict } = extractSuggestedName(null, pages);
  const crossFoot = evaluateCrossFoot(result, null, text.truncated || ocrTruncated);
  return { result, suggestedName, nameConflict, crossFoot };
}

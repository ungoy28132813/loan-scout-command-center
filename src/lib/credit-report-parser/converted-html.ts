/**
 * Read the supported PDF-derived HTML format inside an inert template.
 * Never mount imported markup, evaluate scripts, load images or persist report text.
 * Native SmartCredit website HTML is a separate, not-yet-validated format.
 */
import { parseCoordinates, type PosPage } from "./coordinates";
import { coordinateToParseResult } from "./smartcredit-adapter";
import { evaluateCrossFoot, type IntakeExtraction } from "./intake";
import { MAX_BYTES, MAX_PAGES } from "./pdf";

const MAX_ITEMS = 200_000;
const MAX_DIMENSION = 10_000;

function lengthInPx(value: string): number {
  return /^-?\d+(?:\.\d+)?px$/.test(value) ? Number.parseFloat(value) : NaN;
}

export function readConvertedHtml(html: string): PosPage[] {
  if (new TextEncoder().encode(html).byteLength > MAX_BYTES)
    throw new Error("HTML must be 25 MB or smaller.");
  const template = document.createElement("template");
  template.innerHTML = html;
  try {
    const doc = template.content;
    const marker = doc.querySelector('meta[name="source-format"]')?.getAttribute("content");
    if (!marker?.includes("PDF-derived HTML"))
      throw new Error("Only supported PDF-derived HTML can be previewed. Use the original PDF.");
    const sections = [...doc.querySelectorAll<HTMLElement>("section.page")];
    if (!sections.length || sections.length > MAX_PAGES)
      throw new Error("HTML must contain between 1 and 80 pages.");
    let itemCount = 0;
    return sections.map((section, index) => {
      const width = lengthInPx(section.style.width);
      const height = lengthInPx(section.style.height);
      if (
        !Number.isFinite(width) ||
        !Number.isFinite(height) ||
        width <= 0 ||
        height <= 0 ||
        width > MAX_DIMENSION ||
        height > MAX_DIMENSION ||
        Number(section.dataset["page"]) !== index + 1
      )
        throw new Error("Invalid or out-of-order HTML page geometry.");
      const layer = section.querySelector(".text-layer");
      if (!layer) throw new Error("HTML page is missing its positioned text layer.");
      const spans = [...layer.querySelectorAll<HTMLElement>("span")];
      itemCount += spans.length;
      if (itemCount > MAX_ITEMS) throw new Error("HTML contains too many positioned text items.");
      const items = spans.flatMap((span) => {
        const str = span.textContent ?? "";
        if (!str.trim()) return [];
        const x = lengthInPx(span.style.left);
        const top = lengthInPx(span.style.top);
        const w = lengthInPx(span.style.width);
        const h = lengthInPx(span.style.height);
        const y = height - top - h * 0.8;
        if (
          ![x, y, w, h].every(Number.isFinite) ||
          w < 0 ||
          h <= 0 ||
          str.length > 4096
        )
          throw new Error("Invalid positioned HTML text item.");
        return [{ x, y, w, str }];
      });
      if (!items.length) throw new Error("HTML page has no readable positioned text.");
      return { page: index + 1, width, height, items };
    });
  } finally {
    template.content.replaceChildren();
  }
}

/** Preview only: cannot supply trusted facts or replace the original report evidence. */
export function extractConvertedHtmlPreview(html: string): IntakeExtraction {
  const pages = readConvertedHtml(html);
  const coordinate = parseCoordinates(pages);
  if (!coordinate.recognized) throw new Error("Unsupported SmartCredit layout.");
  coordinate.warnings.push(
    "Payment-grid colors could not be sampled from converted HTML; original PDF review is required.",
  );
  const result = coordinateToParseResult(coordinate, { pageCount: pages.length });
  result.status = "partial";
  for (const score of result.scores) score.needsReview = true;
  for (const field of result.fields) field.needsReview = true;
  for (const account of result.tradelines) account.needsReview = true;
  return {
    result,
    suggestedName: null,
    nameConflict: false,
    crossFoot: evaluateCrossFoot(result, coordinate),
  };
}

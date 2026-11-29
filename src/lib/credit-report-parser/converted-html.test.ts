import { describe, expect, it } from "vitest";
import { extractConvertedHtmlPreview, readConvertedHtml } from "./converted-html";

const span = (str: string, x: number, y: number) =>
  `<span style="left:${x}px;top:${792 - y - 8}px;width:50px;height:10px">${str}</span>`;
const row = (y: number, values: string[]) =>
  values.map((value, i) => span(value, [40, 220, 350, 480][i]!, y)).join("");
const headers = (y: number) => row(y, ["", "TransUnion", "Experian", "Equifax"]);
const page = (body: string) =>
  `<section class="page" data-page="1" style="width:612px;height:792px"><div class="text-layer">${body}</div></section>`;
const wrap = (body: string) => `<meta name="source-format" content="PDF-derived HTML">${body}`;

function syntheticHtml() {
  return wrap(
    page(
      span("Credit Scores", 40, 740) +
        headers(720) +
        row(700, ["", "701", "702", "703"]) +
        span("VantageScore 3.0", 40, 680) +
        span("Personal Information", 40, 660) +
        headers(640) +
        row(620, ["Credit Report Date", "06/15/2025", "06/15/2025", "06/15/2025"]) +
        span("Summary", 40, 600) +
        headers(580) +
        row(560, ["Total Accounts", "1", "0", "1"]) +
        row(540, ["Open Accounts", "1", "0", "1"]) +
        row(520, ["Balances", "$123", "$0", "$456"]) +
        row(500, ["Payments", "$11", "$0", "$22"]) +
        row(480, ["Inquiries (2 Years)", "0", "0", "0"]) +
        span("Revolving Accounts", 40, 440) +
        span("SYNTHETIC BANK", 40, 420) +
        headers(400) +
        row(380, ["Account Number", "****1111", "", "****3333"]) +
        row(360, ["Balance Owed", "$123", "", "$456"]) +
        row(340, ["Payment Amount", "$11", "", "$22"]) +
        row(320, ["Credit Limit", "$1000", "", "$2000"]) +
        row(300, ["Account Status", "Open", "", "Open"]) +
        row(280, ["Account Type", "Credit Card", "", "Credit Card"]),
    ),
  );
}

describe("local converted HTML preview", () => {
  it("extracts bureau-specific readings without shifting an absent middle bureau", () => {
    const { result, crossFoot, suggestedName } = extractConvertedHtmlPreview(syntheticHtml());
    expect(result.scores.map((s) => s.value)).toEqual([701, 702, 703]);
    expect(result.tradelines.map((t) => [t.bureau, t.balance, t.creditLimit])).toEqual([
      ["transunion", 123, 1000],
      ["equifax", 456, 2000],
    ]);
    expect(result.status).toBe("partial");
    expect(result.scores.every((s) => s.needsReview)).toBe(true);
    expect(result.fields.every((f) => f.needsReview)).toBe(true);
    expect(result.tradelines.every((t) => t.needsReview)).toBe(true);
    expect(crossFoot.eligibleForOneClickAccept).toBe(false);
    expect(crossFoot.paymentGridChecked).toBe(false);
    expect(suggestedName).toBeNull();
  });

  it("does not mount active markup", () => {
    const html =
      syntheticHtml() +
      '<script>document.body.dataset.executed="true"</script><img id="imported" src="https://example.invalid/pixel">';
    expect(readConvertedHtml(html)).toHaveLength(1);
    expect(document.body.dataset["executed"]).toBeUndefined();
    expect(document.querySelector("#imported")).toBeNull();
  });

  it("rejects unsupported native HTML instead of guessing its format", () => {
    expect(() => readConvertedHtml("<h1>SmartCredit</h1>")).toThrow(/Only supported/);
  });

  it("rejects missing pages, duplicate page numbers, and malformed coordinates", () => {
    expect(() => readConvertedHtml(wrap(""))).toThrow(/between 1 and 80/);
    expect(() => readConvertedHtml(wrap(page(span("X", 10, 100)) + page(span("Y", 10, 100))))).toThrow(
      /out-of-order/,
    );
    expect(() => readConvertedHtml(wrap(page('<span style="left:auto">X</span>')))).toThrow(
      /Invalid positioned/,
    );
  });
});

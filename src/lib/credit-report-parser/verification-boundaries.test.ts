import { describe, expect, it } from "vitest";
import { calendarMonthCutoff } from "./text";
import { fieldsFromDatedInquiries } from "./inquiries";
import { parseReportText } from "./parse";

describe("extraction verification boundary cases", () => {
  it.each([
    ["2026-05-31", 3, "2026-02-28"],
    ["2024-05-31", 3, "2024-02-29"],
    ["2026-08-31", 6, "2026-02-28"],
    ["2024-02-29", 12, "2023-02-28"],
    ["2026-12-31", 24, "2024-12-31"],
    ["2026-01-15", 3, "2025-10-15"],
    ["2026-05-31", 0, "2026-05-31"],
  ] as const)("clamps %s minus %i calendar months", (date, months, expected) => {
    expect(calendarMonthCutoff(date, months)).toBe(expected);
  });

  it("includes the clamped boundary but excludes the previous day", () => {
    const fields = fieldsFromDatedInquiries(
      [
        {
          page: 1,
          lines: [
            "Hard Inquiries",
            "02/27/2026 SYNTHETIC BANK",
            "02/28/2026 SYNTHETIC BANK",
            "03/01/2026 SYNTHETIC BANK",
          ],
        },
      ],
      "transunion",
      "2026-05-31",
      [],
    );
    expect(fields.find((field) => field.key === "inquiries_3mo")).toMatchObject({
      bureau: "transunion",
      value: 2,
      needsReview: true,
    });
  });

  it("does not label a two-bureau report as a tri-merge", () => {
    const result = parseReportText([
      {
        page: 1,
        lines: [
          "TransUnion   Experian",
          "Credit Report Date: 05/31/2026",
          "Credit Score: 700   710",
        ],
      },
    ]);
    expect(result.bureausDetected).toHaveLength(2);
    expect(result.reportType).toBe("unknown");
  });

  it("does not treat high credit as an explicit credit limit", () => {
    const result = parseReportText([
      {
        page: 1,
        lines: [
          "Experian Credit Report",
          "SYNTHETIC BANK",
          "Account Number: ****1111",
          "Account Type: Revolving",
          "Balance: $100",
          "High Credit: $500",
          "Account Status: Open",
        ],
      },
    ]);
    expect(result.tradelines).toHaveLength(1);
    expect(result.tradelines[0]?.balance).toBe(100);
    expect(result.tradelines[0]?.creditLimit).toBeNull();
  });
});

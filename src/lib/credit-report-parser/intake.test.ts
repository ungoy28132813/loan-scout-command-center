import { describe, expect, it } from "vitest";
import { triple, type CoordinateReport } from "./coordinates";
import { evaluateCrossFoot } from "./intake";
import { coordinateToParseResult } from "./smartcredit-adapter";

function syntheticReport(): CoordinateReport {
  return {
    parserVersion: "synthetic-intake-test",
    recognized: true,
    variant: "classic_3b",
    scores: triple(() => 701),
    scorePage: 1,
    scoreModel: "FICO 8",
    personal: {
      name: triple(() => "SYNTHETIC PERSON"),
      reportDate: triple(() => "2025-05-15"),
      currentAddresses: triple(() => []),
      previousAddresses: triple(() => []),
      employers: triple(() => []),
      birthYear: triple(() => null),
    },
    summary: {
      "Total Accounts": triple(() => "1"),
      "Open Accounts": triple(() => "1"),
      Balances: triple(() => "$123"),
      Payments: triple(() => "$11"),
      Delinquent: triple(() => "0"),
      "Inquiries (2 Years)": triple(() => "0"),
    },
    summaryPages: {},
    tradelines: [
      {
        section: "Revolving",
        creditor: "SYNTHETIC BANK",
        page: 2,
        fields: {
          "Account Number": triple(() => "****0000"),
          "Balance Owed": triple(() => "$123"),
          "Payment Amount": triple(() => "$11"),
          "Credit Limit": triple(() => "$900"),
          "Account Status": triple(() => "Open"),
          "Account Type": triple(() => "Credit Card"),
        },
        originalCreditor: null,
        paymentHistory2Years: triple(() => [
          { month: "2025-04", page: 2, x: 100, y: 100, w: 10, status: "OK" },
        ]),
        daysLate: triple(() => ({ d30: 0, d60: 0, d90: 0 })),
      },
    ],
    inquiries: [],
    inquiryAudit: {
      headerCount: 0,
      counts: triple(() => 0),
      expected: triple(() => 0),
      pass: true,
      mismatches: [],
    },
    warnings: [],
  };
}

function check(input: CoordinateReport) {
  const result = coordinateToParseResult(input, { pageCount: 2 });
  return evaluateCrossFoot(result, input);
}

describe("quick intake acceptance requires positive evidence", () => {
  it("allows explicit staff confirmation for a complete synthetic reconciliation", () => {
    const input = syntheticReport();
    expect(check(input).eligibleForOneClickAccept).toBe(true);
    expect(coordinateToParseResult(input, { pageCount: 2 }).status).toBe("complete_unverified");
  });

  it("blocks missing exact score models despite reconciling summary totals", () => {
    const input = syntheticReport();
    input.scoreModel = null;
    expect(check(input)).toMatchObject({
      missingScoreModels: true,
      scoresReady: false,
      accountsReconciled: true,
      eligibleForOneClickAccept: false,
    });
  });

  it("blocks an absent bureau score", () => {
    const input = syntheticReport();
    input.scores.equifax = null;
    expect(check(input).eligibleForOneClickAccept).toBe(false);
  });

  it("does not interpret a missing monetary summary as a match", () => {
    const input = syntheticReport();
    delete input.summary["Payments"];
    expect(check(input)).toMatchObject({
      paymentsReconciled: false,
      eligibleForOneClickAccept: false,
    });
  });

  it("does not interpret an absent account payment as a reported zero", () => {
    const input = syntheticReport();
    input.summary["Payments"]!.equifax = "$0";
    input.tradelines[0]!.fields["Payment Amount"]!.equifax = null;
    expect(check(input).paymentsReconciled).toBe(false);
  });

  it("requires printed account totals for all three bureaus", () => {
    const input = syntheticReport();
    input.summary["Total Accounts"]!.equifax = null;
    expect(check(input).accountsReconciled).toBe(false);
  });

  it("blocks payment grids with no classified evidence", () => {
    const input = syntheticReport();
    input.tradelines[0]!.paymentHistory2Years = triple(() => [
      { month: "2025-04", page: 2, x: 100, y: 100, w: 10, status: null },
    ]);
    expect(check(input)).toMatchObject({
      paymentGridChecked: false,
      eligibleForOneClickAccept: false,
    });
  });

  it("blocks a report when one bureau has an unclassified payment cell", () => {
    const input = syntheticReport();
    input.tradelines[0]!.paymentHistory2Years.equifax![0]!.status = null;
    expect(check(input)).toMatchObject({
      paymentGridChecked: false,
      eligibleForOneClickAccept: false,
    });
  });

  it("blocks a missing bureau history even if all other observed cells are classified", () => {
    const input = syntheticReport();
    input.tradelines[0]!.paymentHistory2Years.equifax = null;
    expect(check(input)).toMatchObject({
      paymentGridChecked: false,
      eligibleForOneClickAccept: false,
    });
  });

  it("blocks a duplicate month even if every observed cell has a color", () => {
    const input = syntheticReport();
    const history = input.tradelines[0]!.paymentHistory2Years.transunion!;
    history.push({ ...history[0]! });
    expect(check(input).eligibleForOneClickAccept).toBe(false);
  });

  it("blocks sampling failure even if some cells were classified", () => {
    const input = syntheticReport();
    input.warnings.push("Payment-grid colors could not be sampled.");
    expect(check(input).eligibleForOneClickAccept).toBe(false);
  });

  it("blocks flagged readings and duplicate scores", () => {
    const input = syntheticReport();
    const result = coordinateToParseResult(input, { pageCount: 2 });
    result.tradelines[0]!.needsReview = true;
    expect(evaluateCrossFoot(result, input).noReviewFlags).toBe(false);
    result.tradelines[0]!.needsReview = false;
    result.scores.push({ ...result.scores[0]! });
    expect(evaluateCrossFoot(result, input).eligibleForOneClickAccept).toBe(false);
  });

  it("does not claim cross-foot evidence for fallback parsing", () => {
    const input = syntheticReport();
    const result = coordinateToParseResult(input, { pageCount: 2 });
    expect(evaluateCrossFoot(result, null).eligibleForOneClickAccept).toBe(false);
  });

  it("blocks OCR and truncated input", () => {
    const input = syntheticReport();
    const result = coordinateToParseResult(input, { pageCount: 2 });
    expect(evaluateCrossFoot(result, input, true).eligibleForOneClickAccept).toBe(false);
    result.ocrUsed = true;
    expect(evaluateCrossFoot(result, input).eligibleForOneClickAccept).toBe(false);
  });
});

describe("conservative retry and evidence acceptance", () => {
  it.each([
    "Repeated report dates disagree",
    "Repeated account field values disagree",
    "Alternate PDF geometry read conflicts",
    "Payment-grid rendering needed a retry",
  ])("blocks quick acceptance for %s", (warning) => {
    const input = syntheticReport();
    input.warnings.push(warning);
    expect(check(input).eligibleForOneClickAccept).toBe(false);
  });

  it("requires every bureau's printed report date", () => {
    const input = syntheticReport();
    input.personal.reportDate.equifax = null;
    expect(check(input).reportDateValid).toBe(false);
    expect(check(input).eligibleForOneClickAccept).toBe(false);
  });
});

describe("total, open and closed account reconciliation", () => {
  it("blocks mismatched printed open counts even when total counts agree", () => {
    const input = syntheticReport();
    input.summary["Open Accounts"]!.equifax = "0";
    expect(check(input)).toMatchObject({
      accountsReconciled: false,
      eligibleForOneClickAccept: false,
    });
    expect(
      coordinateToParseResult(input, { pageCount: 2 }).tradelines.find(
        (row) => row.bureau === "equifax",
      )?.needsReview,
    ).toBe(true);
  });

  it("blocks contradictory printed closed counts", () => {
    const input = syntheticReport();
    input.summary["Closed Accounts"] = triple(() => "0");
    input.summary["Closed Accounts"].experian = "1";
    expect(check(input).accountsReconciled).toBe(false);
  });

  it.each(["Not Open", "Open/Closed", "Unknown"])(
    "does not infer account state from %s",
    (status) => {
      const input = syntheticReport();
      input.tradelines[0]!.fields["Account Status"]!.transunion = status;
      const result = coordinateToParseResult(input, { pageCount: 2 });
      expect(result.tradelines.find((row) => row.bureau === "transunion")?.isOpen).toBeNull();
      expect(evaluateCrossFoot(result, input).eligibleForOneClickAccept).toBe(false);
    },
  );

  it("blocks conflicting status and rating columns", () => {
    const input = syntheticReport();
    input.tradelines[0]!.fields["Account Rating"] = triple(() => "Closed");
    expect(check(input).accountsReconciled).toBe(false);
  });
});

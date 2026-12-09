import { describe, expect, it } from "vitest";
import { buildBureauProfiles, paydownToTarget } from "./credit-profile";
import { evaluateCrossFoot } from "./intake";
import { coordinateToParseResult } from "./smartcredit-adapter";
import { auditLocations, matchingReadings } from "./golden-audit";
import { triple, type CoordinateReport, type Tradeline } from "./coordinates";

function tradeline(index = 0): Tradeline {
  const values = (value: string) => triple(() => value);
  return {
    section: "Revolving",
    creditor: `SYNTHETIC BANK ${index}`,
    page: 2,
    fields: {
      "Account Number": values("****1111"),
      "Balance Owed": values("$378,038"),
      "Credit Limit": values("$500,000"),
      "Account Status": values("Open"),
      "Account Type": values("Credit Card"),
    },
    originalCreditor: null,
    paymentHistory2Years: triple(() => null),
    daysLate: triple(() => ({ d30: 0, d60: 0, d90: 0 })),
  };
}

function report(): CoordinateReport {
  return {
    parserVersion: "synthetic-coordinate-test",
    recognized: true,
    variant: "classic_3b",
    scores: triple(() => 700),
    scorePage: 1,
    scoreModel: null,
    personal: {
      name: triple(() => "SYNTHETIC PERSON"),
      reportDate: triple(() => "2026-06-15"),
      currentAddresses: triple(() => []),
      previousAddresses: triple(() => []),
      employers: triple(() => []),
      birthYear: triple(() => null),
    },
    summary: {
      "Total Accounts": triple(() => "1"),
      "Open Accounts": triple(() => "1"),
      Delinquent: triple(() => "0"),
      "Inquiries (2 Years)": triple(() => "0"),
    },
    summaryPages: {},
    tradelines: [tradeline()],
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

describe("SmartCredit coordinate adapter", () => {
  it("keeps dollars in dollars and maps the report and score dates", () => {
    const result = coordinateToParseResult(report(), { pageCount: 2 });
    expect(result.reportDate).toBe("2026-06-15");
    expect(result.scores.every((score) => score.scoreDate === "2026-06-15")).toBe(true);
    expect(
      result.tradelines.every((line) => line.balance === 378038 && line.creditLimit === 500000),
    ).toBe(true);
    expect(result.diagnostics).toMatchObject({
      layout: "classic_3b",
      accountBlocks: 1,
      inquiriesReconciled: true,
    });
  });

  it("never infers an unstated score model or marks the result verified", () => {
    const result = coordinateToParseResult(report(), { pageCount: 2 });
    expect(result.scores.every((score) => score.model === null && score.needsReview)).toBe(true);
    expect(result.status).not.toBe("verified" as never);
  });

  it("keeps identical masked accounts in separate blocks", () => {
    const input = report();
    input.tradelines = [tradeline(0), tradeline(1)];
    input.summary["Total Accounts"] = triple(() => "2");
    const result = coordinateToParseResult(input, { pageCount: 2 });
    expect(result.tradelines).toHaveLength(6);
    expect(new Set(result.tradelines.map((line) => line.reconcileKey)).size).toBe(2);
  });

  it("keeps late counts Unknown when any printed count is --", () => {
    const input = report();
    input.tradelines[0]!.daysLate = triple(() => ({ d30: 0, d60: null, d90: 0 }));
    const result = coordinateToParseResult(input, { pageCount: 2 });
    expect(result.tradelines.every((line) => line.lateCount === null)).toBe(true);
  });

  it("flags account-count cross-foot failures instead of silently trusting the rows", () => {
    const input = report();
    input.summary["Total Accounts"] = triple(() => "2");
    const result = coordinateToParseResult(input, { pageCount: 2 });
    expect(result.tradelines.every((line) => line.needsReview)).toBe(true);
    expect(result.warnings.join(" ")).toMatch(/do not reconcile/);
  });

  it("uses adverse payment-grid colors only as a review signal, not a guessed late count", () => {
    const input = report();
    input.tradelines[0]!.paymentHistory2Years.transunion = [
      { month: "2026-01", page: 2, x: 100, y: 100, w: 10, status: "30" },
    ];
    const result = coordinateToParseResult(input, { pageCount: 2 });
    const transunion = result.tradelines.find((line) => line.bureau === "transunion");
    expect(transunion?.lateCount).toBe(0);
    expect(transunion?.needsReview).toBe(true);
    expect(result.warnings.join(" ")).toMatch(/Payment-grid colors conflict/);
  });
});

describe("coordinate verification boundaries", () => {
  it("flags utilization when printed summary values conflict", () => {
    const input = report();
    input.summary["Revolving Utilization"] = triple(() => "12%");
    input.warnings.push("Repeated summary values disagree");
    const result = coordinateToParseResult(input, { pageCount: 2 });
    const fields = result.fields.filter((field) => field.key === "utilization_pct");
    expect(fields).toHaveLength(3);
    expect(fields.every((field) => field.needsReview && field.confidence === "low")).toBe(true);
  });

  it("counts a clamped calendar boundary in dated coordinate inquiries", () => {
    const input = report();
    input.personal.reportDate = triple(() => "2026-05-31");
    input.inquiries = [
      { bureau: "transunion", date: "2026-02-27", page: 2, creditor: "SYNTHETIC BANK" },
      { bureau: "transunion", date: "2026-02-28", page: 2, creditor: "SYNTHETIC BANK" },
    ];
    input.inquiryAudit.expected.transunion = 2;
    const result = coordinateToParseResult(input, { pageCount: 2 });
    expect(
      result.fields.find((field) => field.bureau === "transunion" && field.key === "inquiries_3mo")
        ?.value,
    ).toBe(1);
  });
});

describe("local bureau characteristics", () => {
  function example() {
    const input = report();
    const row = input.tradelines[0]!;
    row.fields["Account Description"] = triple(() => "Individual");
    row.fields["Balance Owed"] = triple(() => "$250");
    row.fields["Credit Limit"] = triple(() => "$1000");
    row.fields["Payment Amount"] = triple(() => "$20");
    row.fields["Date Opened"] = triple(() => "06/15/2024");
    input.summary["Balances"] = triple(() => "$250");
    input.summary["Payments"] = triple(() => "$20");
    return input;
  }
  function profiles(input: CoordinateReport) {
    return buildBureauProfiles(
      input,
      evaluateCrossFoot(coordinateToParseResult(input, { pageCount: 2 }), input),
    );
  }
  it("calculates owned revolving metrics independently of the score model", () => {
    const p = profiles(example())[0]!;
    expect(p).toMatchObject({
      reconciled: true,
      ownedRevolvingLimit: 1000,
      ownedUtilization: 25,
      oldestMonths: 24,
      reportedPayments: 20,
    });
    expect(paydownToTarget(p, 10)).toBe(150);
  });
  it("does not count terminated ownership as owned available credit", () => {
    const input = example();
    input.tradelines[0]!.fields["Account Description"] = triple(() => "Terminated");
    expect(profiles(input)[0]).toMatchObject({
      ownedRevolvingLimit: null,
      authorizedOrTerminated: 1,
    });
  });
  it("does not substitute high balance for an absent or zero limit", () => {
    const input = example();
    input.tradelines[0]!.fields["Credit Limit"] = triple(() => "$0");
    input.tradelines[0]!.fields["High Balance"] = triple(() => "$500");
    expect(profiles(input)[0]?.ownedUtilization).toBeNull();
  });
});

describe("supplemental account metadata", () => {
  function example() {
    const input = report();
    const row = input.tradelines[0]!;
    row.fields["Account Description"] = triple(() => "Individual");
    row.fields["Date Opened"] = triple(() => "06/15/2024");
    row.fields["Date Reported"] = triple(() => "06/01/2026");
    row.fields["Account Description"]!.experian = "Terminated";
    input.sourceLocations = Object.fromEntries(
      ["transunion", "experian", "equifax"].flatMap((b) =>
        ["Account Description", "Date Opened", "Date Reported"].map((label) => [
          `accounts/1/${b}/${label}`,
          [{ page: 2, x: 210, y: 100, width: 30 }],
        ]),
      ),
    );
    return input;
  }
  it("preserves ownership and exact source pages independently per bureau", () => {
    const source = example();
    const result = coordinateToParseResult(source, { pageCount: 2 });
    expect(result.tradelines[0]?.metadata).toEqual({
      ownership: "individual",
      openedOn: "2024-06-15",
      reportedOn: "2026-06-01",
      ownershipPage: 2,
      openedPage: 2,
      reportedPage: 2,
    });
    expect(result.tradelines[1]?.metadata?.ownership).toBe("terminated");
    expect(matchingReadings(result)["result/accounts/1/openedOn"]).toBe("2024-06-15");
    expect(auditLocations(source, result)["result/accounts/1/openedOn"]?.[0]?.page).toBe(2);
  });
  it("does not infer unrecognized ownership or missing source locations", () => {
    const input = example();
    input.tradelines[0]!.fields["Account Description"]!.transunion = "Other";
    delete input.sourceLocations!["accounts/1/transunion/Date Opened"];
    expect(coordinateToParseResult(input, { pageCount: 2 }).tradelines[0]?.metadata).toMatchObject({
      ownership: null,
      openedOn: null,
      reportedOn: "2026-06-01",
    });
  });
  it("rejects conflicting, impossible or future account dates", () => {
    const input = example();
    input.tradelines[0]!.fields["Date Opened"]!.transunion = "06/10/2026";
    input.tradelines[0]!.fields["Date Opened"]!.experian = "02/30/2026";
    input.tradelines[0]!.fields["Date Reported"]!.equifax = "06/20/2026";
    const result = coordinateToParseResult(input, { pageCount: 2 });
    expect(result.tradelines[0]?.metadata).toMatchObject({ openedOn: null, reportedOn: null });
    expect(result.tradelines[1]?.metadata?.openedOn).toBeNull();
    expect(result.tradelines[2]?.metadata?.reportedOn).toBeNull();
  });
});

describe("printed total account population evidence", () => {
  it("records a printed count only with an original PDF source location", () => {
    const input = report();
    input.sourceLocations = {
      "summary/transunion/Total Accounts": [{ page: 2, x: 220, y: 100, width: 10 }],
    };
    const result = coordinateToParseResult(input, { pageCount: 2 });
    const totals = result.fields.filter((f) => f.key === "total_tradelines");
    expect(totals).toHaveLength(1);
    expect(totals[0]).toMatchObject({ bureau: "transunion", value: 1, page: 2 });
  });
});

describe("partial account population planning observations", () => {
  it("retains an explicitly located individual revolving limit without verifying the population", () => {
    const input = report();
    input.summary["Total Accounts"] = triple(() => "2");
    input.tradelines[0]!.fields["Account Description"] = triple(() => "Individual");
    input.tradelines[0]!.fields["Account Description"]!.experian = "Authorized User";
    input.sourceLocations = Object.fromEntries(
      ["transunion", "experian"].flatMap((bureau) =>
        ["Account Description", "Account Type", "Account Status", "Credit Limit"].map(
          (label) => [
            `accounts/1/${bureau}/${label}`,
            [{ page: 2, x: 220, y: 100, width: 20 }],
          ],
        ),
      ),
    );
    const result = coordinateToParseResult(input, { pageCount: 2 });
    expect(result.diagnostics?.accountPopulation?.[0]).toEqual({
      bureau: "transunion",
      printedTotal: 2,
      observedTotal: 1,
      mismatch: true,
    });
    expect(result.tradelines[0]).toMatchObject({
      needsReview: true,
      partialPlanningLimit: 500000,
      metadata: { ownership: null },
    });
    expect(result.tradelines[1]?.partialPlanningLimit).toBeUndefined();
    expect(result.tradelines[2]?.partialPlanningLimit).toBeUndefined();
    expect(
      coordinateToParseResult(input, { pageCount: 2, truncated: true }).tradelines[0]
        ?.partialPlanningLimit,
    ).toBeUndefined();
    input.warnings.push("Repeated account field values disagree");
    expect(
      coordinateToParseResult(input, { pageCount: 2 }).tradelines[0]?.partialPlanningLimit,
    ).toBeUndefined();
  });
});
